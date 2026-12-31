import { t } from './textes.ts';
import type { Catalogue, Element, Entree, Parcours, Probleme } from './types.ts';
import { FICHIER_CATEGORIES, lireCategories, peutEtreCategorie } from './categories.ts';
import { lireFiche, lireParcours } from './fiche.ts';

/** Lit tout un dépôt. `lire` rend le texte d'un fichier. Sert à la ligne de commande et aux contrôles GitHub. */
export function lireDepot(elements: Element[], lire: (chemin: string) => string): { catalogue: Catalogue; problemes: Probleme[] } {
  const problemes: Probleme[] = [];
  const dossiers = new Map<string, { categorie: string; id: string; elements: Element[] }>();
  for (const e of elements) {
    const [categorie, id, ...reste] = e.chemin.split('/');
    if (!peutEtreCategorie(categorie) || !id || (!reste.length && id === 'README.md')) continue;
    if (!reste.length) { problemes.push({ niveau: 'erreur', chemin: e.chemin, message: t.lecture.fichierIsoleChaqueEntreeSon }); continue; }
    const cle = `${categorie}/${id}`;
    if (!dossiers.has(cle)) dossiers.set(cle, { categorie: categorie!, id, elements: [] });
    dossiers.get(cle)!.elements.push({ chemin: reste.join('/'), taille: e.taille });
  }
  const parId = new Map<string, string[]>();
  for (const [cle, d] of dossiers) parId.set(d.id, [...(parId.get(d.id) ?? []), cle]);
  for (const cles of parId.values()) if (cles.length > 1) for (const c of cles) {
    problemes.push({ niveau: 'erreur', chemin: `${c}/README.md`, message: t.lecture.identifiantUtiliseDeuxFois(cles.join(' et ')) });
  }
  const ids = new Set(parId.keys());
  const entrees: Entree[] = [];
  for (const [cle, d] of dossiers) {
    if (!d.elements.some((e) => e.chemin === 'README.md')) { problemes.push({ niveau: 'erreur', chemin: cle, message: t.lecture.readmeMdAbsent }); continue; }
    const r = lireFiche(d.categorie, d.id, lire(`${cle}/README.md`), d.elements, { ids });
    problemes.push(...r.problemes);
    if (r.entree) entrees.push(r.entree);
  }
  const parcours: Parcours[] = [];
  for (const e of elements) {
    const m = /^parcours\/([^/]+)\.md$/.exec(e.chemin);
    if (!m || m[1] === 'README') continue;
    const r = lireParcours(m[1]!, lire(e.chemin), ids);
    problemes.push(...r.problemes);
    if (r.parcours) parcours.push(r.parcours);
  }
  const c = elements.some((e) => e.chemin === FICHIER_CATEGORIES) ? lireCategories(lire(FICHIER_CATEGORIES)) : null;
  problemes.push(...c?.problemes ?? []);
  return { catalogue: { version: 1, entrees, parcours, ...(c?.categories ? { categories: c.categories } : {}) }, problemes };
}
