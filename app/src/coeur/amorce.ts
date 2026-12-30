import { DEBUT, FIN, genererIndex } from '../../../noyau/index.ts';
import { publier, type Changements, type Instantane } from './depot.ts';
import { demander, Souci, type PontApi } from './pont.ts';

const README = `# Babel

Tout ce que je veux garder et retrouver, au même endroit : procédures, logiciels, sites, modèles 3D, listes, notes, fichiers, et le reste. Chaque chose a sa fiche, avec du texte et, selon les cas, des images, des fichiers ou un lien.

Cette bibliothèque se consulte et se complète avec l'app Babel. Elle reste lisible sans elle, dossier par dossier.

## Index

${DEBUT}
${FIN}

## Comment c'est rangé

Chaque rayon est un dossier, et chaque fiche un dossier de ce rayon. Pour créer un rayon, il suffit d'ajouter un dossier. Les [parcours](parcours/README.md) sont des suites de fiches à suivre dans l'ordre.

## Ce qui n'entre jamais ici

Mots de passe, jetons, clés de licence et données personnelles. Un secret envoyé par erreur reste dans l'historique : il faut le révoquer, pas seulement l'effacer.
`;

export type EtatDepot = 'babel' | 'vide' | 'autre';

/** Un dépôt sans commit, ou avec seulement un README, peut devenir un Babel. Tout autre contenu est laissé tranquille. */
export async function examiner(pont: PontApi, depot: string): Promise<EtatDepot> {
  let r;
  try { r = await demander(pont, 'GET', `repos/${depot}/git/trees/main?recursive=1`); }
  catch (e) { if (e instanceof Souci && (e.genre === 'conflit' || e.genre === 'introuvable')) return 'vide'; throw e; }
  const chemins: string[] = r.corps.tree.map((n: any) => n.path);
  if (chemins.includes('catalogue.json')) return 'babel';
  return chemins.every((c) => /^(README\.md|LICENSE|\.gitignore)$/i.test(c)) ? 'vide' : 'autre';
}

export async function amorcer(pont: PontApi, depot: string): Promise<Instantane> {
  if (await examiner(pont, depot) !== 'vide') throw new Souci('saisie', 'Ce dépôt contient déjà autre chose. Choisir un dépôt vide.');
  try { await demander(pont, 'GET', `repos/${depot}/git/ref/heads/main`); }
  catch (e) {
    if (!(e instanceof Souci) || (e.genre !== 'conflit' && e.genre !== 'introuvable')) throw e;
    // Un dépôt sans aucun commit : seule cette route sait créer le premier.
    await demander(pont, 'PUT', `repos/${depot}/contents/README.md`, { message: 'Premier fichier', content: btoa('# Babel\n'), branch: 'main' });
  }
  const { instantane } = await publier(pont, depot, 'Création de la bibliothèque', async () => {
    const changements: Changements = new Map();
    for (const [chemin, texte] of genererIndex({ version: 1, entrees: [], parcours: [] }, README)) changements.set(chemin, { texte });
    return { changements, resultat: null };
  });
  if (!instantane) throw new Souci('autre', "La bibliothèque n'a pas pu être créée.");
  return instantane;
}
