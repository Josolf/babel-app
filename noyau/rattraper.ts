import { t } from './textes.ts';
import type { Catalogue, Entree, Parcours } from './types.ts';
import { FICHIER_CATEGORIES, lireCategories, peutEtreCategorie } from './categories.ts';
import { lireFiche, lireParcours } from './fiche.ts';

export interface Illisible { chemin: string; message: string }
type Arbre = ReadonlyMap<string, { sha: string; taille: number }>;

export const cheminFiche = (e: Pick<Entree, 'categorie' | 'id'>) => `${e.categorie}/${e.id}/README.md`;
export const cheminParcours = (p: Pick<Parcours, 'id'>) => `parcours/${p.id}.md`;

/**
 * Le catalogue remis d'accord avec le dépôt : fiches et parcours ajoutés, modifiés ou supprimés directement sur GitHub,
 * sans que l'index ait été recalculé. Seuls les fichiers dont l'empreinte a changé sont relus. `lire` rend `null` si le
 * texte n'est pas disponible. Une page qui contient une erreur garde sa dernière version connue et est signalée.
 */
export async function rattraper(c: Catalogue, arbre: Arbre, lire: (chemin: string) => Promise<string | null>): Promise<{ catalogue: Catalogue; illisibles: Illisible[] }> {
  const fiches = new Map<string, { categorie: string; id: string; elements: { chemin: string; taille: number }[] }>(), parcours: string[] = [];
  for (const [chemin, n] of arbre) {
    const [cat, id, ...reste] = chemin.split('/');
    if (cat === 'parcours' && id && !reste.length && /^(?!README).*\.md$/.test(id)) parcours.push(chemin);
    if (!peutEtreCategorie(cat) || !reste.length || !arbre.has(`${cat}/${id}/README.md`)) continue;
    const cle = `${cat}/${id}/README.md`;
    if (!fiches.has(cle)) fiches.set(cle, { categorie: cat, id: id!, elements: [] });
    fiches.get(cle)!.elements.push({ chemin: reste.join('/'), taille: n.taille });
  }
  const ids = new Set([...fiches.values()].map((f) => f.id));
  const empreintes: Record<string, string> = {}, illisibles: Illisible[] = [];
  // Un catalogue écrit avant les empreintes est cru sur parole.
  const change = (chemin: string) => !!c.empreintes && c.empreintes[chemin] !== arbre.get(chemin)!.sha;
  const relire = async <T>(chemin: string, ancien: T | undefined, analyser: (texte: string) => { valeur?: T | undefined; problemes: { niveau: string; message: string }[] }): Promise<T | undefined> => {
    const garder = () => { const e = c.empreintes?.[chemin]; if (ancien && e) empreintes[chemin] = e; return ancien; };
    const texte = await lire(chemin);
    if (texte === null) return garder();
    const r = analyser(texte);
    if (r.valeur) { empreintes[chemin] = arbre.get(chemin)!.sha; return r.valeur; }
    illisibles.push({ chemin, message: r.problemes.find((p) => p.niveau === 'erreur')?.message ?? t.rattraper.pageIllisible });
    return garder();
  };

  const connues = new Map(c.entrees.map((e) => [cheminFiche(e), e]));
  const entrees = await Promise.all([...fiches].map(async ([chemin, f]) => {
    const ancien = connues.get(chemin);
    const joints = (l: string[]) => l.sort().join('\n');
    const memes = !!ancien && joints([...ancien.images.map((i) => `images/${i.nom}`), ...ancien.fichiers.map((x) => `fichiers/${x.nom}`)])
      === joints(f.elements.map((e) => e.chemin).filter((x) => /^images\/[^/]+$|^fichiers\//.test(x)));
    if (ancien && memes && !change(chemin)) { empreintes[chemin] = arbre.get(chemin)!.sha; return ancien; }
    return relire<Entree>(chemin, ancien, (t) => { const r = lireFiche(f.categorie, f.id, t, f.elements, { ids }); return { valeur: r.entree, problemes: r.problemes }; });
  }));
  const anciens = new Map(c.parcours.map((p) => [cheminParcours(p), p]));
  const suites = await Promise.all(parcours.map(async (chemin) => {
    const ancien = anciens.get(chemin);
    if (ancien && !change(chemin)) { empreintes[chemin] = arbre.get(chemin)!.sha; return ancien; }
    return relire<Parcours>(chemin, ancien, (t) => { const r = lireParcours(chemin.slice(9, -3), t, ids); return { valeur: r.parcours, problemes: r.problemes }; });
  }));

  let categories = c.categories;
  if (!arbre.has(FICHIER_CATEGORIES)) categories = undefined;
  else if (!categories || change(FICHIER_CATEGORIES)) categories = await relire(FICHIER_CATEGORIES, categories, (t) => { const r = lireCategories(t); return { valeur: r.categories, problemes: r.problemes }; });
  else empreintes[FICHIER_CATEGORIES] = arbre.get(FICHIER_CATEGORIES)!.sha;

  const vus = new Map<string, string>(), uniques: Entree[] = [];
  // Les fiches déjà connues passent avant les nouvelles, si deux portent le même identifiant.
  for (const e of entrees.filter((x) => !!x).sort((a, b) => Number(connues.has(cheminFiche(b))) - Number(connues.has(cheminFiche(a))))) {
    const autre = vus.get(e.id);
    if (autre) { illisibles.push({ chemin: cheminFiche(e), message: t.rattraper.autreFicheAppelleDeja(e.id, autre) }); delete empreintes[cheminFiche(e)]; continue; }
    vus.set(e.id, cheminFiche(e)); uniques.push(e);
  }
  return { catalogue: { version: 1, entrees: uniques, parcours: suites.filter((x) => !!x), ...(categories ? { categories } : {}), empreintes }, illisibles: illisibles.sort((a, b) => (a.chemin < b.chemin ? -1 : 1)) };
}
