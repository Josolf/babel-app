import { parse, stringify } from 'yaml';
import { CATEGORIES, ID_VALIDE, type Catalogue, type InfosCategorie, type Probleme } from './types.ts';

/** Noms affichés des catégories ajoutées. Facultatif : sans ce fichier, le nom du dossier sert de titre. */
export const FICHIER_CATEGORIES = 'categories.yaml';
/** Dossiers du dépôt qui ne contiennent pas de fiches. */
const RESERVES = new Set(['app', 'docs', 'noyau', 'tests', 'parcours', 'modeles-de-fiche', 'node_modules', 'images']);

/** Tout dossier non réservé, à la racine, peut être une catégorie. */
export const peutEtreCategorie = (dossier: string | undefined): dossier is string => !!dossier && !dossier.startsWith('.') && !RESERVES.has(dossier);
export const categorieValide = (c: string) => ID_VALIDE.test(c) && peutEtreCategorie(c);

/** Là où une fiche sans capture paraît inachevée. Ailleurs, une liste ou une note se suffit à elle-même. */
const ILLUSTREES = new Set(['procedures', 'logiciels', 'mes-outils', 'modeles-3d', 'configurations', 'scripts']);
export const veutDesCaptures = (c: string) => ILLUSTREES.has(c);

/** La source la plus probable d'une nouvelle fiche, d'après son rayon. */
export function sourceProbable(c: string): 'winget' | 'github' | 'lien' | 'fichiers' | 'aucune' {
  return c === 'logiciels' ? 'winget' : c === 'mes-outils' ? 'github' : c === 'sites' ? 'lien' : ['modeles-3d', 'ressources', 'configurations', 'scripts'].includes(c) ? 'fichiers' : 'aucune';
}

type AvecCategories = Pick<Catalogue, 'entrees' | 'categories'>;
export function infosCategorie(c: string, catalogue?: AvecCategories): InfosCategorie {
  return CATEGORIES[c] ?? catalogue?.categories?.[c] ?? { nom: c.replace(/-/g, ' ').replace(/^./, (l) => l.toUpperCase()), phrase: '' };
}

const alphabetique = new Intl.Collator('fr', { sensitivity: 'base', numeric: true });
/** Les catégories proposées d'office, puis celles ajoutées, par ordre alphabétique. */
export function listeCategories(catalogue: AvecCategories): string[] {
  const base = Object.keys(CATEGORIES);
  const plus = [...new Set([...Object.keys(catalogue.categories ?? {}), ...catalogue.entrees.map((e) => e.categorie)])].filter((c) => !(c in CATEGORIES));
  return [...base, ...plus.sort((a, b) => alphabetique.compare(infosCategorie(a, catalogue).nom, infosCategorie(b, catalogue).nom))];
}

export function lireCategories(texte: string): { categories?: Record<string, InfosCategorie>; problemes: Probleme[] } {
  const rate = (message: string) => ({ problemes: [{ niveau: 'erreur' as const, chemin: FICHIER_CATEGORIES, message }] });
  let v: unknown;
  try { v = parse(texte, { schema: 'core' }) ?? {}; } catch { return rate('le fichier est illisible'); }
  if (typeof v !== 'object' || Array.isArray(v)) return rate('une ligne par catégorie est attendue : « jeux-video: { nom: Jeux vidéo, phrase: Mes jeux } »');
  const categories: Record<string, InfosCategorie> = {};
  for (const [id, x] of Object.entries(v as Record<string, unknown>)) {
    if (!categorieValide(id)) return rate(`« ${id} » ne peut pas servir de catégorie : minuscules sans accent, avec des tirets, et pas le nom d'un dossier de Babel`);
    const { nom, phrase } = (typeof x === 'string' ? { nom: x } : x ?? {}) as { nom?: unknown; phrase?: unknown };
    categories[id] = { nom: typeof nom === 'string' && nom.trim() ? nom.trim() : infosCategorie(id).nom, phrase: typeof phrase === 'string' ? phrase.trim().replace(/\.$/, '') : '' };
  }
  return { categories, problemes: [] };
}
export const composerCategories = (c: Record<string, InfosCategorie>) => `# Noms affichés des catégories ajoutées à Babel. La clé est le nom du dossier.\n${stringify(c, { lineWidth: 0 })}`;
