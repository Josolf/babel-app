import type { FichierRelease } from '../../../noyau/types.ts';
import { demander, Souci, type PontApi } from './pont.ts';

export interface Asset { id: number; name: string; size: number; digest?: string | null; download_count?: number }
export interface Release { id: number; tag_name: string; name?: string | null; published_at?: string | null; assets: Asset[]; html_url?: string }

export async function releaseParNom(pont: PontApi, depot: string, tag: string): Promise<Release | null> {
  try { return (await demander(pont, 'GET', `repos/${depot}/releases/tags/${tag}`)).corps as Release; }
  catch (e) { if (e instanceof Souci && e.genre === 'introuvable') return null; throw e; }
}

export async function garantirRelease(pont: PontApi, depot: string, tag: string, titre: string, texte: string): Promise<Release> {
  // « latest » désigne l'app Babel elle-même : les fichiers d'une fiche ne doivent pas prendre sa place.
  return await releaseParNom(pont, depot, tag)
    ?? (await demander(pont, 'POST', `repos/${depot}/releases`, { tag_name: tag, name: titre, body: texte, make_latest: 'false' })).corps as Release;
}

export async function dernierRelease(pont: PontApi, depot: string): Promise<Release | null> {
  try { return (await demander(pont, 'GET', `repos/${depot}/releases/latest`)).corps as Release; }
  catch (e) { if (e instanceof Souci && e.genre === 'introuvable') return null; throw e; }
}

/** Retire de la Release les fichiers dont la fiche n'a plus besoin, puis la Release si elle est vide. */
export async function nettoyerRelease(pont: PontApi, depot: string, tag: string, garder: FichierRelease[]): Promise<void> {
  const r = await releaseParNom(pont, depot, tag);
  if (!r) return;
  const noms = new Set(garder.map((f) => f.nom));
  const trop = r.assets.filter((a) => !noms.has(a.name));
  for (const a of trop) await demander(pont, 'DELETE', `repos/${depot}/releases/assets/${a.id}`);
  if (trop.length === r.assets.length) await demander(pont, 'DELETE', `repos/${depot}/releases/${r.id}`);
}
