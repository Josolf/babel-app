import { t } from '../../../noyau/textes.ts';
/** Les tours de l'accueil : choix gardé, heure du décor et chromas. */
/** Leurs noms, dans la langue de l'app. */
export const HEURES = { auto: t.decor.selonHeure, aube: t.decor.aube, jour: t.decor.jour, soir: t.decor.soir, nuit: t.decor.nuit } as const;
export type Heure = keyof typeof HEURES;
export type Moment = Exclude<Heure, 'auto'>;

/** Aube de 6 h à 9 h, jour jusqu'à 18 h, soir jusqu'à 21 h, puis nuit. */
export const heureDuMoment = (h: number): Moment => (h < 6 || h >= 21 ? 'nuit' : h < 9 ? 'aube' : h < 18 ? 'jour' : 'soir');

/** Dans combien de millisecondes le décor changera : à 6 h, 9 h, 18 h ou 21 h. */
export function avantChangement(d: Date): number {
  const h = [6, 9, 18, 21, 30].find((x) => x > d.getHours())!;
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), h).getTime() - d.getTime();
}

/** Le choix enregistré, « style/chroma ». Jusqu'à la 0.3.0, seul le chroma du Château était gardé. Sans choix valable : le premier style. */
export function lireChoix(garde: string | null, styles: Record<string, { aPart?: boolean; chromas: string[] }>): string {
  const ancien = Object.keys(styles).find((s) => styles[s]!.aPart), [s, c] = (garde?.includes('/') ? garde : `${ancien}/${garde}`).split('/') as [string, string];
  if (Object.hasOwn(styles, s) && styles[s]!.chromas.includes(c)) return `${s}/${c}`;
  const premier = Object.keys(styles)[0]!; return `${premier}/${styles[premier]!.chromas[0]}`;
}

const TABLE = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n; });
/** Change des couleurs dans la palette d'un PNG indexé : { rang: '#rrvvbb' }. */
export function recolorer(png: Uint8Array<ArrayBuffer>, echanges: Record<string, string>): Uint8Array<ArrayBuffer> {
  const o = png.slice(), v = new DataView(o.buffer); let p = 8;
  while (v.getUint32(p + 4) !== 0x504c5445) { p += v.getUint32(p) + 12; if (p + 8 > o.length) throw new Error(t.decor.imageSansPalette); }
  const n = v.getUint32(p);
  for (const [rang, h] of Object.entries(echanges)) for (let j = 0; j < 3; j++) o[p + 8 + Number(rang) * 3 + j] = parseInt(h.slice(1 + j * 2, 3 + j * 2), 16);
  let r = 0xffffffff; for (let i = p + 4; i < p + 8 + n; i++) r = TABLE[(r ^ o[i]!) & 255]! ^ (r >>> 8);
  v.setUint32(p + 8 + n, ~r >>> 0); return o;
}
