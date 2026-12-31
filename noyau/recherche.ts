import type { Catalogue, Entree } from './types.ts';
import { infosCategorie, lignee } from './categories.ts';
import { depotDe } from './types.ts';

export const simplifier = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

export function identifiant(titre: string): string { return simplifier(titre.replace(/œ/gi, 'oe').replace(/æ/gi, 'ae')).replace(/ /g, '-').slice(0, 60).replace(/-$/, ''); }

/** Distance d'édition, inversions comprises, abandonnée au-delà de `max`. */
function distance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let avant: number[] = [], ligne = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const suivante = [i];
    for (let j = 1; j <= b.length; j++) {
      let v = Math.min(ligne[j]! + 1, suivante[j - 1]! + 1, ligne[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, avant[j - 2]! + 1);
      suivante[j] = v;
    }
    if (Math.min(...suivante) > max) return max + 1;
    avant = ligne; ligne = suivante;
  }
  return ligne[b.length]!;
}

interface Fiche<E extends Entree> { entree: E; champs: { mots: string[]; poids: number }[] }
export type Index<E extends Entree = Entree> = Fiche<E>[];

export function preparer<E extends Entree>(entrees: E[], categories?: Catalogue['categories']): Index<E> {
  const catalogue = categories ? { entrees, categories } : undefined;
  return entrees.map((e) => ({
    entree: e,
    champs: [
      { mots: simplifier(`${e.titre} ${e.id}`).split(' '), poids: 10 },
      { mots: e.etiquettes.flatMap((t) => simplifier(t).split(' ')), poids: 6 },
      { mots: simplifier(e.resume).split(' '), poids: 3 },
      { mots: simplifier(`${lignee(e.categorie).map((c) => infosCategorie(c, catalogue).nom).join(' ')} ${e.source.type === 'winget' ? e.source.id : ''} ${depotDe(e.source) ?? ''}`).split(' '), poids: 2 },
    ],
  }));
}

function note(mot: string, cible: string): number {
  if (cible === mot) return 1;
  if (cible.startsWith(mot)) return 0.8;
  if (mot.length >= 3 && cible.includes(mot)) return 0.5;
  if (mot.length >= 4) {
    const max = mot.length >= 7 ? 2 : 1;
    const d = Math.min(distance(mot, cible, max), cible.length > mot.length ? distance(mot, cible.slice(0, mot.length), max) : max + 1);
    if (d <= max) return 0.4 - d * 0.1;
  }
  return 0;
}

/** Chaque mot cherché doit se retrouver quelque part dans la fiche. */
export function chercher<E extends Entree>(index: Index<E>, requete: string): E[] {
  const mots = simplifier(requete).split(' ').filter(Boolean);
  if (!mots.length) return index.map((f) => f.entree);
  // Un même mot revient dans des centaines de fiches : il n'est comparé qu'une fois.
  const notes = mots.map(() => new Map<string, number>());
  const resultats: { e: E; n: number }[] = [];
  for (const f of index) {
    let total = 0;
    for (const [k, m] of mots.entries()) {
      let meilleur = 0;
      const vues = notes[k]!;
      for (const c of f.champs) for (const cible of c.mots) {
        let n = vues.get(cible);
        if (n === undefined) { n = note(m, cible); vues.set(cible, n); }
        if (n * c.poids > meilleur) meilleur = n * c.poids;
      }
      if (!meilleur) { total = 0; break; }
      total += meilleur;
    }
    if (total) resultats.push({ e: f.entree, n: total - (f.entree.etat === 'archive' ? 5 : 0) });
  }
  return resultats.sort((a, b) => b.n - a.n).map((r) => r.e);
}
