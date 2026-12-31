import { chercherSecrets } from './secrets.ts';
import { t } from './textes.ts';
import type { Probleme } from './types.ts';

/** Ce qu'un fichier révèle sans qu'on le voie : position, auteur, nom de compte, secrets. Le même contrôle dans l'app et en ligne de commande.
 *  Rien n'est exécuté, et chaque lecture est bornée : un fichier piégé ne peut ni remplir la mémoire ni tourner sans fin. */
export interface Lecteur { taille: number; lire(debut: number, fin: number): Promise<Uint8Array> }
export interface Examen { problemes: Probleme[]; /** Trop gros pour être lu en entier. */ partiel: boolean }

const Mo = 1 << 20;
/** Au-delà, un fichier ordinaire n'est lu qu'au début et à la fin. */
const LU = 32 * Mo;
const ZIP = { fichiers: 5000, profondeur: 3, un: 32 * Mo, tout: 256 * Mo };

export const memoire = (o: Uint8Array): Lecteur => ({ taille: o.length, lire: async (a, b) => o.subarray(a, b) });

/** Fichiers et dossiers qui n'ont rien à faire dans un partage. */
export const INTERDITS: [RegExp, string][] = [
  [/(^|\/)\.env(\.(?!example|exemple|sample)[^/]*)?$/i, t.scanner.fichierReglagesSecrets],
  [/\.(key|pem|pfx|p12|jks|keystore|ppk)$/i, t.scanner.cleOuCertificat],
  [/(^|\/)(id_(rsa|ed25519|ecdsa)|adbkey)$/i, t.scanner.clePersonnelle],
  [/(^|\/)(\.git|node_modules|\.venv|venv|__pycache__|\.pytest_cache)\//i, t.scanner.dossierTravailInutileIci],
];
const CHEMIN = /[A-Z]:[\\/]+Users[\\/]+(?!Public\b|Default\b|runneradmin\b)[A-Za-z0-9._-]{2,}/i;

/** Un caractère par octet, exactement : le décodeur « latin1 » des navigateurs change les octets 80 à 9F. */
const latin = (o: Uint8Array) => { const l: string[] = []; for (let i = 0; i < o.length; i += 8192) l.push(String.fromCharCode(...o.subarray(i, i + 8192))); return l.join(''); }, utf8 = (o: Uint8Array) => new TextDecoder().decode(o);
const vueDe = (o: Uint8Array) => new DataView(o.buffer, o.byteOffset, o.byteLength);
const commence = (o: Uint8Array, s: string, a = 0) => { for (let i = 0; i < s.length; i++) if (o[a + i] !== s.charCodeAt(i)) return false; return true; };

/** Décompresse au plus `max` octets, puis s'arrête : une archive peut annoncer peu et contenir énormément. */
async function gonfler(o: Uint8Array, format: 'deflate' | 'deflate-raw', max: number): Promise<{ octets: Uint8Array; coupe: boolean }> {
  const lecteur = new Blob([o as BlobPart]).stream().pipeThrough(new DecompressionStream(format)).getReader(), l: Uint8Array[] = [];
  let n = 0, coupe = false;
  try {
    for (;;) { const { done, value } = await lecteur.read(); if (done) break; l.push(value as Uint8Array); n += value.length; if (n >= max) { coupe = true; await lecteur.cancel().catch(() => {}); break; } }
  } catch (e) { if (!n) throw e; } // Des octets en trop à la fin, courants dans un PDF.
  const r = new Uint8Array(n); let p = 0; for (const x of l) { r.set(x, p); p += x.length; } return { octets: r, coupe };
}

/** Les étiquettes d'un bloc EXIF : position, auteur et numéro de série. Les décalages viennent du fichier : tout est vérifié. */
function lireExif(o: Uint8Array): Set<string> {
  const trouve = new Set<string>(), petit = commence(o, 'II'); if (!petit && !commence(o, 'MM')) return trouve;
  const v = vueDe(o), u16 = (p: number) => (p + 2 <= o.length ? v.getUint16(p, petit) : 0), u32 = (p: number) => (p + 4 <= o.length ? v.getUint32(p, petit) : 0);
  const vus = new Set<number>();
  const dossier = (p: number, quoi: 'image' | 'photo' | 'gps') => {
    if (!p || vus.has(p) || vus.size > 8) return; vus.add(p);
    for (let n = Math.min(u16(p), 500), i = 0; i < n; i++) {
      const e = p + 2 + i * 12, nom = u16(e), nombre = u32(e + 4);
      if (quoi === 'gps') { if (nom === 2 && nombre) trouve.add(t.scanner.position); continue; }
      if (nom === 0x8825) dossier(u32(e + 8), 'gps'); else if (nom === 0x8769) dossier(u32(e + 8), 'photo');
      else if ((nom === 0x013b || nom === 0x9c9d || nom === 0xa430) && nombre > 1) trouve.add(t.scanner.auteurPhoto);
      else if (nom === 0xa431 && nombre > 1) trouve.add(t.scanner.serieAppareil);
    }
  };
  dossier(u32(4), 'image'); return trouve;
}
const sansBalises = (s: string) => s.replace(/<[^>]*>/g, ' ').replace(/&(amp|lt|gt|quot|apos);/g, (_, x: string) => ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" })[x]!).replace(/\s+/g, ' ').trim();
/** Un nom de programme n'est pas un auteur. */
const nomUtile = (s: string) => { const x = s.replace(/[\p{Cc}]/gu, '').trim(); return x && !/^(python-docx|openpyxl|unknown|anonymous|user|admin|microsoft office user|un-named|apache poi|libreoffice.*|adobe.*|canva|n\/a)$/i.test(x) ? x.slice(0, 80) : ''; };
function lireXmp(s: string): Set<string> {
  const r = new Set<string>();
  if (/exif:GPSLatitude|<geo:lat/i.test(s)) r.add(t.scanner.position);
  for (const m of s.matchAll(/<(dc:creator|pdf:Author)\b[^>]*>([\s\S]{0,2000}?)<\/\1>/g)) { const n = nomUtile(sansBalises(m[2]!)); if (n) r.add(t.scanner.auteur(n)); }
  return r;
}

/** Les morceaux d'une image, et ceux qui parlent de la personne plutôt que de l'image. */
interface Morceau { debut: number; fin: number; quoi?: 'exif' | 'xmp' | 'texte' | 'jeter'; donnees?: Uint8Array; octets?: Uint8Array }
function decouperImage(o: Uint8Array): { sorte: 'jpeg' | 'png' | 'webp'; morceaux: Morceau[] } | null {
  const v = vueDe(o), l: Morceau[] = [];
  if (o[0] === 0xff && o[1] === 0xd8) {
    l.push({ debut: 0, fin: 2 }); let p = 2;
    while (p + 4 <= o.length && o[p] === 0xff && o[p + 1] !== 0xda) {
      const n = v.getUint16(p + 2), fin = p + 2 + n, m = o[p + 1]!; if (n < 2 || fin > o.length) return null;
      l.push({ debut: p, fin, ...(m === 0xe1 && commence(o, 'Exif\0\0', p + 4) ? { quoi: 'exif', donnees: o.subarray(p + 10, fin) } : m === 0xe1 && commence(o, 'http://ns.adobe.com/x', p + 4) ? { quoi: 'xmp', donnees: o.subarray(p + 4, fin) } : m === 0xed || m === 0xfe ? { quoi: 'texte', donnees: o.subarray(p + 4, fin) } : {}) as Partial<Morceau> });
      p = fin;
    }
    l.push({ debut: p, fin: o.length }); return { sorte: 'jpeg', morceaux: l };
  }
  if (commence(o, '\x89PNG\r\n\x1a\n')) {
    l.push({ debut: 0, fin: 8 }); let p = 8;
    while (p + 12 <= o.length) {
      const n = v.getUint32(p), fin = p + 12 + n; if (fin > o.length) return null;
      const nom = latin(o.subarray(p + 4, p + 8)), d = o.subarray(p + 8, p + 8 + n);
      l.push({ debut: p, fin, ...(nom === 'eXIf' ? { quoi: 'exif', donnees: d } : nom === 'iTXt' && commence(d, 'XML:com.adobe.xmp') ? { quoi: 'xmp', donnees: d } : /^[tiz](TXt|EXt)$/.test(nom) ? { quoi: 'texte', donnees: d } : nom === 'tIME' ? { quoi: 'jeter' } : {}) as Partial<Morceau> });
      p = fin;
    }
    return { sorte: 'png', morceaux: l };
  }
  if (commence(o, 'RIFF') && commence(o, 'WEBP', 8)) {
    l.push({ debut: 0, fin: 12 }); let p = 12;
    while (p + 8 <= o.length) {
      const n = v.getUint32(p + 4, true), fin = Math.min(o.length, p + 8 + n + (n & 1)), nom = latin(o.subarray(p, p + 4)); if (p + 8 + n > o.length) return null;
      const d = o.subarray(p + 8, p + 8 + n);
      l.push({ debut: p, fin, ...(nom === 'EXIF' ? { quoi: 'exif', donnees: commence(d, 'Exif\0\0') ? d.subarray(6) : d } : nom === 'XMP ' ? { quoi: 'xmp', donnees: d } : {}) as Partial<Morceau> });
      p = fin;
    }
    return { sorte: 'webp', morceaux: l };
  }
  return null;
}

/** L'image à l'identique, au pixel près, sans position, auteur ni texte caché. Son orientation est gardée. `null` : rien à retirer, ou un format inconnu. */
export function nettoyerImage(o: Uint8Array): Uint8Array | null {
  const d = decouperImage(o); if (!d || !d.morceaux.some((m) => m.quoi)) return null;
  const gardes: Uint8Array[] = [];
  for (const m of d.morceaux) {
    if (!m.quoi) { gardes.push(o.slice(m.debut, m.fin)); continue; }
    const sens = m.quoi === 'exif' && d.sorte === 'jpeg' ? orientation(m.donnees!) : 1;
    if (sens > 1) gardes.push(Uint8Array.from([0xff, 0xe1, 0, 34, 0x45, 0x78, 0x69, 0x66, 0, 0, 0x4d, 0x4d, 0, 42, 0, 0, 0, 8, 0, 1, 0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, sens, 0, 0, 0, 0, 0, 0]));
  }
  const r = new Uint8Array(gardes.reduce((n, x) => n + x.length, 0)); let p = 0; for (const x of gardes) { r.set(x, p); p += x.length; }
  // Le WebP annonce sa taille, et la présence de ces blocs.
  if (d.sorte === 'webp') { vueDe(r).setUint32(4, r.length - 8, true); if (commence(r, 'VP8X', 12)) r[20]! &= ~0x0c; }
  return r;
}
function orientation(o: Uint8Array): number {
  const petit = commence(o, 'II'), v = vueDe(o); if (o.length < 10) return 1;
  const p = v.getUint32(4, petit); if (p + 2 > o.length) return 1;
  for (let i = 0; i < Math.min(v.getUint16(p, petit), 500); i++) { const e = p + 2 + i * 12; if (e + 12 > o.length) break; if (v.getUint16(e, petit) === 0x0112) { const s = v.getUint16(e + 8, petit); return s >= 1 && s <= 8 ? s : 1; } }
  return 1;
}

/** Un texte de PDF : « (Jean Dupont) », avec ses échappements, ou « <FEFF004A…> ». */
function texteDePdf(s: string): string {
  let o: number[];
  if (s.startsWith('<')) o = (s.slice(1, -1).replace(/\s/g, '').match(/../g) ?? []).map((x) => parseInt(x, 16) || 0);
  else o = [...s.slice(1, -1).replace(/\\([0-7]{1,3}|[\s\S])/g, (_, c: string) => (/^[0-7]/.test(c) ? String.fromCharCode(parseInt(c, 8) & 255) : ({ n: ' ', r: ' ', t: ' ' } as Record<string, string>)[c] ?? c))].map((c) => c.charCodeAt(0) & 255);
  return o[0] === 0xfe && o[1] === 0xff ? new TextDecoder('utf-16be').decode(Uint8Array.from(o.slice(2))) : String.fromCharCode(...o.slice(0, 500));
}
async function lirePdf(o: Uint8Array): Promise<{ constats: Set<string>; protege: boolean }> {
  const s = latin(o), constats = new Set<string>(), textes = [s]; let flux = 0, gonfle = 0;
  // Les PDF récents rangent l'auteur dans un bloc compressé.
  for (let p = s.indexOf('stream'); p >= 0 && flux < 20_000 && gonfle < 64 * Mo; p = s.indexOf('stream', p + 6)) {
    if (s.startsWith('end', p - 3)) continue; flux++;
    const avant = s.slice(Math.max(0, p - 600), p), entete = avant.slice(avant.lastIndexOf(' obj') + 1); if (!/\/(ObjStm|Metadata)\b/.test(entete) || !entete.includes('FlateDecode')) continue;
    const a = p + (s[p + 6] === '\r' ? 8 : 7), b = s.indexOf('endstream', a); if (b < 0) break;
    try { const x = await gonfler(o.subarray(a, b), 'deflate', 8 * Mo); gonfle += x.octets.length; textes.push(latin(x.octets)); } catch { /* bloc illisible */ }
  }
  for (const x of textes) {
    for (const m of x.matchAll(/\/Author\s*(\((?:\\[\s\S]|[^\\)]){0,500}\)|<[0-9A-Fa-f\s]{0,2000}>)/g)) { const n = nomUtile(texteDePdf(m[1]!)); if (n) constats.add(t.scanner.auteur(n)); }
    for (const y of lireXmp(utf8(Uint8Array.from(x.slice(Math.max(0, x.indexOf('<x:xmpmeta')), x.lastIndexOf('</x:xmpmeta>') + 1), (c) => c.charCodeAt(0))))) constats.add(y);
  }
  return { constats, protege: /\/Encrypt\s+\d+\s+\d+\s+R/.test(s) };
}

export interface EntreeZip { nom: string; methode: number; comprime: number; taille: number; local: number; chiffre: boolean }
/** La table des fichiers d'une archive ZIP, sans la lire en entier. Un DOCX, un XLSX, un ODT, un 3MF ou un APK en est une. */
export async function tableZip(l: Lecteur): Promise<EntreeZip[]> {
  const rate = () => new Error(t.scanner.archiveIllisible), queue = await l.lire(Math.max(0, l.taille - 66_000), l.taille);
  let f = queue.length - 22; while (f >= 0 && !commence(queue, 'PK\x05\x06', f)) f--; if (f < 0) throw rate();
  const v = vueDe(queue), nombre = v.getUint16(f + 10, true), taille = v.getUint32(f + 12, true), debut = v.getUint32(f + 16, true);
  if (nombre === 0xffff || debut + taille > l.taille || taille > 32 * Mo) throw rate();
  const o = await l.lire(debut, debut + taille), w = vueDe(o), r: EntreeZip[] = []; let p = 0;
  for (let i = 0; i < nombre; i++) {
    if (p + 46 > o.length || !commence(o, 'PK\x01\x02', p)) throw rate();
    const n = w.getUint16(p + 28, true);
    r.push({ nom: utf8(o.subarray(p + 46, p + 46 + n)).replace(/\\/g, '/'), chiffre: !!(w.getUint16(p + 8, true) & 1), methode: w.getUint16(p + 10, true), comprime: w.getUint32(p + 20, true), taille: w.getUint32(p + 24, true), local: w.getUint32(p + 42, true) });
    p += 46 + n + w.getUint16(p + 30, true) + w.getUint16(p + 32, true);
  }
  return r;
}
async function sortirDuZip(l: Lecteur, e: EntreeZip): Promise<{ octets: Uint8Array; coupe: boolean }> {
  const t0 = await l.lire(e.local, e.local + 30); if (!commence(t0, 'PK\x03\x04')) throw new Error(t.scanner.archiveIllisible);
  const v = vueDe(t0), a = e.local + 30 + v.getUint16(26, true) + v.getUint16(28, true), brut = await l.lire(a, Math.min(l.taille, a + Math.min(e.comprime, ZIP.un)));
  return e.methode === 8 ? gonfler(brut, 'deflate-raw', ZIP.un) : e.methode === 0 ? { octets: brut, coupe: e.comprime > ZIP.un } : Promise.reject(new Error(t.scanner.archiveIllisible));
}
/** Les pages d'un document de bureau qui nomment des personnes. */
const PAGES_NOMINATIVES = /^(docProps\/(core|app)\.xml|meta\.xml|word\/(comments|document|people)\.xml|ppt\/commentAuthors\.xml|xl\/(persons\/person|comments\d*)\.xml|3D\/3dmodel\.model)$/;
function lireBureau(nom: string, s: string): Set<string> {
  const r = new Set<string>(), noter = (x: string) => { const n = nomUtile(sansBalises(x)); if (n) r.add(t.scanner.auteur(n)); };
  for (const m of s.matchAll(/<(dc:creator|cp:lastModifiedBy|meta:initial-creator|Company|Manager)\b[^>]*>([^<]{1,300})</g)) noter(m[2]!);
  if (nom.startsWith('3D/')) for (const m of s.slice(0, 200_000).matchAll(/<metadata name="(?:Designer|Copyright)"[^>]*>([^<]{1,300})</g)) noter(m[1]!);
  else for (const m of s.matchAll(/(?:w:author|displayName|<p:cmAuthor[^>]* name)="([^"]{1,200})"/g)) noter(m[1]!);
  return r;
}

export async function examiner(chemin: string, l: Lecteur, profondeur = 0, etat = { lu: 0 }): Promise<Examen> {
  const problemes: Probleme[] = INTERDITS.filter(([r]) => r.test(chemin)).map(([, quoi]) => ({ niveau: 'erreur', chemin, message: t.scanner.aRetirer(quoi) }));
  const alerte = (message: string) => { if (!problemes.some((p) => p.message === message)) problemes.push({ niveau: 'attention', chemin, message }); };
  let partiel = false;
  const tete = await l.lire(0, Math.min(l.taille, 16));

  if (commence(tete, 'PK\x03\x04')) {
    let table: EntreeZip[]; try { table = await tableZip(l); } catch { alerte(t.scanner.archiveIllisibleControlerMain); return { problemes, partiel }; }
    if (table.length > ZIP.fichiers) partiel = true;
    for (const e of table.slice(0, ZIP.fichiers)) {
      const la = `${chemin}!/${e.nom}`; if (e.nom.endsWith('/')) continue;
      if (e.chiffre) { alerte(t.scanner.archiveProtegee); continue; }
      if (etat.lu > ZIP.tout || profondeur >= ZIP.profondeur) { partiel = true; for (const [r, quoi] of INTERDITS) if (r.test(la)) problemes.push({ niveau: 'erreur', chemin: la, message: t.scanner.aRetirer(quoi) }); continue; }
      try {
        const x = await sortirDuZip(l, e); etat.lu += x.octets.length; partiel ||= x.coupe;
        if (PAGES_NOMINATIVES.test(e.nom)) for (const c of lireBureau(e.nom, utf8(x.octets))) alerte(c);
        const r = await examiner(la, memoire(x.octets), profondeur + 1, etat); partiel ||= r.partiel; problemes.push(...r.problemes);
      } catch { alerte(t.scanner.archiveIllisibleControlerMain); }
    }
    return { problemes, partiel };
  }
  // 7z, RAR, gzip, xz, bzip2 et zstd : rien ici ne sait les ouvrir.
  if ([[0x37, 0x7a, 0xbc, 0xaf], [0x52, 0x61, 0x72, 0x21], [0x1f, 0x8b], [0xfd, 0x37, 0x7a, 0x58], [0x42, 0x5a, 0x68], [0x28, 0xb5, 0x2f, 0xfd]].some((x) => x.every((n, k) => tete[k] === n))) { alerte(t.scanner.archiveIllisibleControlerMain); return { problemes, partiel }; }

  partiel = l.taille > 2 * LU;
  const morceaux = partiel ? [await l.lire(0, LU), await l.lire(l.taille - LU, l.taille)] : [await l.lire(0, l.taille)], debut = morceaux[0]!;
  const image = partiel ? null : decouperImage(debut);
  if (image) {
    for (const m of image.morceaux) {
      if (m.quoi === 'exif') for (const c of lireExif(m.donnees!)) alerte(c);
      if (m.quoi === 'xmp') for (const c of lireXmp(utf8(m.donnees!))) alerte(c);
      if (m.quoi === 'texte') { const s = latin(m.donnees!); if (/^Author\0/.test(s)) alerte(t.scanner.auteurPhoto); problemes.push(...chercherSecrets(chemin, s).map(({ ligne: _, ...p }) => p)); }
    }
    return { problemes, partiel };
  }
  if (commence(tete, '%PDF')) {
    for (const o of morceaux) { const { constats, protege } = await lirePdf(o); for (const c of constats) alerte(c); if (protege) alerte(t.scanner.pdfProtege); }
    return { problemes, partiel };
  }
  for (const o of morceaux) {
    if (o.subarray(0, 8000).includes(0)) {
      const s = latin(o);
      // Photos HEIC, vidéos et TIFF : la position est dans un bloc EXIF ou une étiquette « ©xyz ».
      if (commence(tete, 'ftyp', 4) || /^(II\*\0|MM\0\*)/.test(s)) {
        if (/\xa9xyz|com\.apple\.quicktime\.location/.test(s)) alerte(t.scanner.position);
        for (const m of s.matchAll(/Exif\0\0(?=II|MM)/g)) for (const c of lireExif(o.subarray(m.index + 6, m.index + 6 + Mo))) alerte(c);
        if (/^(II|MM)/.test(s)) for (const c of lireExif(o)) alerte(c);
      }
      if (CHEMIN.test(s) || CHEMIN.test(new TextDecoder('utf-16le').decode(o))) alerte(t.scanner.cheminContenantNomCompteDans);
    } else problemes.push(...chercherSecrets(chemin, utf8(o)));
  }
  return { problemes, partiel };
}
