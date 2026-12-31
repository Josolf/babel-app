import { langue, t } from './textes.ts';
import { parse, stringify } from 'yaml';
import { CATEGORIES, ID_VALIDE, type Catalogue, type InfosCategorie, type Probleme } from './types.ts';

/** Noms affichés des catégories ajoutées. Facultatif : sans ce fichier, le nom du dossier sert de titre. */
export const FICHIER_CATEGORIES = 'categories.yaml';
/** Dossiers du dépôt qui ne contiennent pas de fiches. */
const RESERVES = new Set(['app', 'docs', 'noyau', 'tests', 'parcours', 'modeles-de-fiche', 'node_modules', 'images']);

/** Tout dossier non réservé, à la racine, peut être une catégorie. */
export const peutEtreCategorie = (dossier: string | undefined): dossier is string => !!dossier && !dossier.startsWith('.') && !RESERVES.has(dossier);
/** Un rayon, ou un sous-rayon comme « jeux/mods/minecraft ». */
export const categorieValide = (c: string) => { const p = c.split('/'); return p.length <= 8 && p.every((x) => ID_VALIDE.test(x)) && peutEtreCategorie(p[0]); };
export const estDans = (c: string, rayon: string) => c === rayon || c.startsWith(`${rayon}/`);
export const parentDe = (c: string) => c.split('/').slice(0, -1).join('/');
/** « jeux/mods » : jeux, puis jeux/mods. */
export const lignee = (c: string) => c.split('/').map((_, i, p) => p.slice(0, i + 1).join('/'));

/** Là où une fiche sans capture paraît inachevée. Ailleurs, une liste ou une note se suffit à elle-même. */
const ILLUSTREES = new Set(['procedures', 'logiciels', 'mes-outils', 'modeles-3d', 'configurations', 'scripts']);
export const veutDesCaptures = (c: string) => ILLUSTREES.has(c.split('/')[0]!);

/** La source la plus probable d'une nouvelle fiche, d'après son rayon. */
export function sourceProbable(rayon: string): 'winget' | 'github' | 'lien' | 'fichiers' | 'aucune' {
  const c = rayon.split('/')[0]!;
  return c === 'logiciels' ? 'winget' : c === 'mes-outils' ? 'github' : c === 'sites' ? 'lien' : ['modeles-3d', 'ressources', 'configurations', 'scripts'].includes(c) ? 'fichiers' : 'aucune';
}

type AvecCategories = Pick<Catalogue, 'entrees' | 'categories'>;
export function infosCategorie(c: string, catalogue?: AvecCategories): InfosCategorie {
  return CATEGORIES[c] ?? catalogue?.categories?.[c] ?? { nom: c.split('/').pop()!.replace(/-/g, ' ').replace(/^./, (l) => l.toUpperCase()), phrase: '' };
}

const alphabetique = new Intl.Collator(langue, { sensitivity: 'base', numeric: true });
/** Les rayons proposés d'office, puis ceux ajoutés, par ordre alphabétique. Chaque sous-rayon suit son rayon. */
export function listeCategories(catalogue: AvecCategories): string[] {
  const enfants = new Map<string, Set<string>>();
  const noter = (c: string) => { for (const x of lignee(c)) { const p = parentDe(x); if (!enfants.has(p)) enfants.set(p, new Set()); enfants.get(p)!.add(x); } };
  for (const c of [...Object.keys(CATEGORIES), ...Object.keys(catalogue.categories ?? {}), ...new Set(catalogue.entrees.map((e) => e.categorie))]) noter(c);
  const rang = Object.fromEntries(Object.keys(CATEGORIES).map((c, i) => [c, i]));
  const suite = (parent: string): string[] => [...enfants.get(parent) ?? []]
    .map((c) => ({ c, nom: infosCategorie(c, catalogue).nom }))
    .sort((a, b) => (rang[a.c] ?? 99) - (rang[b.c] ?? 99) || alphabetique.compare(a.nom, b.nom)).flatMap(({ c }) => [c, ...suite(c)]);
  return suite('');
}

export function lireCategories(texte: string): { categories?: Record<string, InfosCategorie>; problemes: Probleme[] } {
  const rate = (message: string) => ({ problemes: [{ niveau: 'erreur' as const, chemin: FICHIER_CATEGORIES, message }] });
  let v: unknown;
  try { v = parse(texte, { schema: 'core' }) ?? {}; } catch { return rate(t.categories.fichierIllisible); }
  if (typeof v !== 'object' || Array.isArray(v)) return rate(t.categories.ligneParCategorieAttendueJeux);
  const categories: Record<string, InfosCategorie> = {};
  for (const [id, x] of Object.entries(v as Record<string, unknown>)) {
    if (!categorieValide(id)) return rate(t.categories.nePeutPasServirCategorie(id));
    const { nom, phrase } = (typeof x === 'string' ? { nom: x } : x ?? {}) as { nom?: unknown; phrase?: unknown };
    categories[id] = { nom: typeof nom === 'string' && nom.trim() ? nom.trim() : infosCategorie(id).nom, phrase: typeof phrase === 'string' ? phrase.trim().replace(/\.$/, '') : '' };
  }
  return { categories, problemes: [] };
}
export const composerCategories = (c: Record<string, InfosCategorie>) => t.categories.nomsAffichesCategoriesAjouteesBabel(stringify(c, { lineWidth: 0 }));
