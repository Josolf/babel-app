import { t } from '../../../noyau/textes.ts';
import { DEBUT, FIN, genererIndex } from '../../../noyau/index.ts';
import { publier, type Changements, type Instantane } from './depot.ts';
import { demander, Souci, type PontApi } from './pont.ts';

const README = t.amorce.babelToutQueJeVeux(DEBUT, FIN);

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
  if (await examiner(pont, depot) !== 'vide') throw new Souci('saisie', t.amorce.depotContientDejaAutreChose);
  try { await demander(pont, 'GET', `repos/${depot}/git/ref/heads/main`); }
  catch (e) {
    if (!(e instanceof Souci) || (e.genre !== 'conflit' && e.genre !== 'introuvable')) throw e;
    // Un dépôt sans aucun commit : seule cette route sait créer le premier.
    await demander(pont, 'PUT', `repos/${depot}/contents/README.md`, { message: t.amorce.premierFichier, content: btoa('# Babel\n'), branch: 'main' });
  }
  const { instantane } = await publier(pont, depot, t.amorce.creationBibliotheque, async () => {
    const changements: Changements = new Map();
    for (const [chemin, texte] of genererIndex({ version: 1, entrees: [], parcours: [] }, README)) changements.set(chemin, { texte });
    return { changements, resultat: null };
  });
  if (!instantane) throw new Souci('autre', t.amorce.bibliothequePasPuEtreCreee);
  return instantane;
}
