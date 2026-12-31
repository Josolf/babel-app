import { t } from '../../../noyau/textes.ts';
import type { Joint } from './operations.ts';
import { Souci, type Pont } from './pont.ts';

const COTE_MAX = 1920;

export const versBase64 = (o: Uint8Array) => { let s = ''; for (let i = 0; i < o.length; i += 32_768) s += String.fromCharCode(...o.subarray(i, i + 32_768)); return btoa(s); };
export const depuisBase64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
export const numero = (nom: string) => Number(/^(\d+)/.exec(nom)?.[1] ?? 0);

/** Le prochain nom libre : 03-reglages.webp. */
export function nomSuivant(images: Joint[], base: string, extension = 'webp'): string {
  const n = Math.max(0, ...images.map((i) => numero(i.nom))) + 1;
  return `${String(n).padStart(2, '0')}-${base || 'capture'}.${extension}`;
}

/** L'image dessinée sur un canevas, réduite si elle dépasse `cote`. */
export async function chargerImage(f: Blob, cote: number): Promise<HTMLCanvasElement> {
  let bitmap: ImageBitmap;
  try { bitmap = await createImageBitmap(f); } catch { throw new Souci('saisie', t.images.fichierPasImageLisible); }
  const r = Math.min(1, cote / Math.max(bitmap.width, bitmap.height)), c = document.createElement('canvas');
  c.width = Math.round(bitmap.width * r); c.height = Math.round(bitmap.height * r);
  const x = c.getContext('2d')!;
  x.imageSmoothingQuality = 'high';
  x.drawImage(bitmap, 0, 0, c.width, c.height);
  bitmap.close();
  return c;
}

const enWebp = async (c: HTMLCanvasElement) => {
  const b = await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/webp', 0.86));
  if (!b || b.type !== 'image/webp') throw new Souci('autre', t.images.imagePasPuEtreConvertie);
  return new Uint8Array(await b.arrayBuffer());
};
const points = (c: HTMLCanvasElement) => c.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, c.width, c.height).data;

/** Au-delà, les contours fins comme ceux des lettres commencent à baver. */
const NETTETE = 6.5;
/** L'écart de lumière, en moyenne quadratique, des carrés de 16 points les plus abîmés : un sur deux cents. */
export function perte(a: Uint8ClampedArray, b: Uint8ClampedArray, largeur: number): number {
  const colonnes = Math.max(1, Math.floor(largeur / 16)), lignes = Math.max(1, Math.floor(a.length / 4 / largeur / 16)), somme = new Float64Array(colonnes * lignes);
  for (let y = 0; y < lignes * 16; y++) for (let x = 0; x < colonnes * 16; x++) {
    const i = (y * largeur + x) * 4, e = ((a[i]! - b[i]!) * 77 + (a[i + 1]! - b[i + 1]!) * 151 + (a[i + 2]! - b[i + 2]!) * 28) / 256 || 0;
    somme[(y >> 4) * colonnes + (x >> 4)]! += e * e;
  }
  return Math.sqrt(somme.sort()[Math.floor((somme.length - 1) * 0.995)]! / 256);
}

/** La même image en AVIF, si elle y gagne en poids sans perdre en netteté. Un appareil qui ne sait pas la relire garde le WebP. */
async function enAvif(pont: Pont, c: HTMLCanvasElement, webp: number): Promise<Uint8Array | null> {
  const v = points(c), rvb = new Uint8Array(v.length / 4 * 3);
  for (let i = 0, k = 0; i < v.length; i += 4) { if (v[i + 3] !== 255) return null; rvb[k++] = v[i]!; rvb[k++] = v[i + 1]!; rvb[k++] = v[i + 2]!; }
  const o = depuisBase64(await pont.moteur('photo', { rvb: versBase64(rvb), largeur: c.width }) as string);
  if (o.length > webp * 0.85) return null;
  const relue = await chargerImage(new Blob([o as BlobPart], { type: 'image/avif' }), COTE_MAX);
  return relue.width === c.width && relue.height === c.height && perte(v, points(relue), c.width) <= NETTETE ? o : null;
}

/** Réduit une image et la convertit. Le passage par le canevas retire aussi les métadonnées. */
export async function reduire(f: Blob, pont?: Pont): Promise<{ base64: string; taille: number; extension: 'webp' | 'avif' }> {
  const c = await chargerImage(f, COTE_MAX), webp = await enWebp(c), avif = pont ? await enAvif(pont, c, webp.length).catch(() => null) : null, o = avif ?? webp;
  return { base64: versBase64(o), taille: o.length, extension: avif ? 'avif' : 'webp' };
}

/** Pour une page publique : le WebP s'affiche partout. */
export async function compatible(nom: string, o: Uint8Array): Promise<[string, Uint8Array]> {
  return nom.endsWith('.avif') ? [nom.replace(/avif$/, 'webp'), await enWebp(await chargerImage(new Blob([o as BlobPart], { type: 'image/avif' }), COTE_MAX))] : [nom, o];
}
