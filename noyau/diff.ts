/** Ce qui change entre deux textes : des morceaux gardés, retirés ou ajoutés, dans l'ordre de lecture. */
export interface Morceau { genre: 'egal' | 'moins' | 'plus'; texte: string }

/** Plus longue suite commune de deux listes. Au-delà de la limite, tout est donné comme remplacé. */
function comparer(a: string[], b: string[], limite: number): Morceau[] {
  let d = 0, fa = a.length, fb = b.length;
  while (d < fa && d < fb && a[d] === b[d]) d++;
  while (fa > d && fb > d && a[fa - 1] === b[fb - 1]) { fa--; fb--; }
  const x = a.slice(d, fa), y = b.slice(d, fb), sortie: Morceau[] = [];
  const dire = (genre: Morceau['genre'], l: string[]) => { if (!l.length) return; const n = sortie.at(-1); if (n?.genre === genre) n.texte += l.join(''); else sortie.push({ genre, texte: l.join('') }); };
  dire('egal', a.slice(0, d));
  if (x.length * y.length > limite) { dire('moins', x); dire('plus', y); }
  else {
    const l = y.length + 1, t = new Uint32Array((x.length + 1) * l);
    for (let i = x.length - 1; i >= 0; i--) for (let j = y.length - 1; j >= 0; j--) t[i * l + j] = x[i] === y[j] ? t[(i + 1) * l + j + 1]! + 1 : Math.max(t[(i + 1) * l + j]!, t[i * l + j + 1]!);
    let i = 0, j = 0;
    while (i < x.length || j < y.length) {
      if (i < x.length && j < y.length && x[i] === y[j]) { dire('egal', [x[i]!]); i++; j++; }
      else if (i < x.length && (j >= y.length || t[(i + 1) * l + j]! >= t[i * l + j + 1]!)) dire('moins', [x[i++]!]);
      else dire('plus', [y[j++]!]);
    }
  }
  dire('egal', a.slice(fa));
  return sortie;
}

const lignes = (s: string) => s.match(/[^\n]*\n|[^\n]+$/g) ?? [];
const mots = (s: string) => s.match(/\s+|[\p{L}\p{N}]+|[^\s\p{L}\p{N}]/gu) ?? [];

/** Compare ligne à ligne, puis mot à mot à l'intérieur des lignes remplacées. */
export function differences(avant: string, apres: string): Morceau[] {
  const l = comparer(lignes(avant), lignes(apres), 4_000_000), sortie: Morceau[] = [];
  for (let i = 0; i < l.length; i++) {
    const a = l[i]!, b = l[i + 1];
    if (a.genre === 'moins' && b?.genre === 'plus') { sortie.push(...comparer(mots(a.texte), mots(b.texte), 1_000_000)); i++; }
    else sortie.push(a);
  }
  return sortie;
}
