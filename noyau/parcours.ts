import type { Catalogue, Parcours, Vue } from './types.ts';
import { listeCategories } from './categories.ts';
import { parTitre } from './index.ts';

/** Un parcours vu comme une fiche : rangé dans Procédures, avec ses étapes à cocher. */
export const vueDeParcours = (p: Parcours): Vue => ({
  id: p.id, categorie: 'procedures', titre: p.titre, resume: p.resume, etiquettes: p.etiquettes ?? [], etat: 'actif', source: { type: 'aucune' }, partage: 'prive',
  voir_aussi: [], images: [], fichiers: [], liens: [], manques: [], etapes: p.etapes, parcours: true,
});

/** Tout ce que la bibliothèque montre, dans l'ordre des rayons puis des titres. */
export function vues(c: Catalogue): Vue[] {
  if (!c.parcours.length) return c.entrees;
  const rang = new Map(listeCategories(c).map((x, i) => [x, i]));
  return [...c.entrees, ...c.parcours.map(vueDeParcours)].sort((a, b) => rang.get(a.categorie)! - rang.get(b.categorie)! || parTitre(a, b));
}
/** Une fiche et un parcours peuvent porter le même identifiant. */
export const cleDeVue = (v: Vue) => `${v.parcours ? 'parcours' : 'fiche'}/${v.id}`;
