import { t } from '../../../noyau/textes.ts';
import type { Joint } from './operations.ts';
import { Souci } from './pont.ts';

const COTE_MAX = 1920;

export const versBase64 = (o: Uint8Array) => { let s = ''; for (let i = 0; i < o.length; i += 32_768) s += String.fromCharCode(...o.subarray(i, i + 32_768)); return btoa(s); };
export const depuisBase64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
export const numero = (nom: string) => Number(/^(\d+)/.exec(nom)?.[1] ?? 0);

/** Le prochain nom libre : 03-reglages.webp. */
export function nomSuivant(images: Joint[], base: string): string {
  const n = Math.max(0, ...images.map((i) => numero(i.nom))) + 1;
  return `${String(n).padStart(2, '0')}-${base || 'capture'}.webp`;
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

/** Réduit une capture et la convertit en WebP. Le passage par le canevas retire aussi les métadonnées. */
export async function reduire(f: Blob): Promise<{ base64: string; taille: number }> {
  const c = await chargerImage(f, COTE_MAX);
  const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/webp', 0.86));
  if (!blob || blob.type !== 'image/webp') throw new Souci('autre', t.images.imagePasPuEtreConvertie);
  const o = new Uint8Array(await blob.arrayBuffer());
  return { base64: versBase64(o), taille: o.length };
}
