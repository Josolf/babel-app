import { demander, Souci, type PontApi } from './pont.ts';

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
