import { t } from '../../../noyau/textes.ts';
import { rattraper, type Illisible } from '../../../noyau/rattraper.ts';
import type { Catalogue } from '../../../noyau/types.ts';
import type { Chiffree } from './archive.ts';
import { demander, Souci, type PontApi } from './pont.ts';

export interface Noeud { sha: string; taille: number }
export type Arbre = Map<string, Noeud>;
export interface Instantane { arbre: Arbre; catalogue: Catalogue; horsLigne: boolean; date: number; illisibles: Illisible[]; /** Ce qu'une archive chiffrée ajoute. */ chiffree?: Chiffree }

/** `null` supprime le fichier ; `sha` réutilise un contenu déjà présent. */
export type Contenu = { texte: string } | { base64: string } | { sha: string } | null;
export type Changements = Map<string, Contenu>;

function lireArbre(corps: any): Arbre {
  if (corps.truncated) throw new Souci('autre', t.depot.archiveTropGrandePourEtre);
  return new Map(corps.tree.filter((n: any) => n.type === 'blob').map((n: any) => [n.path, { sha: n.sha, taille: n.size ?? 0 }]));
}

/** Le catalogue, complété par ce qui a été ajouté ou modifié directement sur GitHub. */
async function lireCatalogue(pont: PontApi, depot: string, arbre: Arbre): Promise<{ catalogue: Catalogue; illisibles: Illisible[] }> {
  const n = arbre.get('catalogue.json');
  if (!n) throw new Souci('introuvable', t.depot.depotPasArchiveBabelCatalogue);
  const c = JSON.parse(await pont.texte(n.sha, depot)) as Catalogue;
  if (c.version !== 1) throw new Souci('autre', t.depot.archiveEteEcriteParVersion);
  return rattraper(c, arbre, (chemin) => pont.texte(arbre.get(chemin)!.sha, depot).catch(() => null));
}

/** Une seule demande suffit, plus le catalogue s'il a changé. */
export async function charger(pont: PontApi, depot: string, cacheDabord = false): Promise<Instantane> {
  const r = await demander(pont, 'GET', `repos/${depot}/git/trees/main?recursive=1`, undefined, cacheDabord);
  const arbre = lireArbre(r.corps);
  return { arbre, ...await lireCatalogue(pont, depot, arbre), horsLigne: r.hors_ligne, date: r.date };
}

/** L'empreinte que git donne à un texte : évite d'envoyer ce qui n'a pas changé. */
export async function empreinte(texte: string): Promise<string> {
  const corps = new TextEncoder().encode(texte), tete = new TextEncoder().encode(`blob ${corps.length}\0`);
  const tout = new Uint8Array(tete.length + corps.length);
  tout.set(tete); tout.set(corps, tete.length);
  return [...new Uint8Array(await crypto.subtle.digest('SHA-1', tout))].map((o) => o.toString(16).padStart(2, '0')).join('');
}

/**
 * Applique une modification en un seul commit. Si quelqu'un a envoyé autre chose entre-temps, `faire` est rejoué sur
 * l'état le plus récent : rien n'est écrasé. `faire` lève un « conflit » si la même fiche a changé.
 */
export async function publier<T>(pont: PontApi, depot: string, message: string, faire: (base: { arbre: Arbre; lire: (chemin: string) => Promise<string> }) => Promise<{ changements: Changements; resultat: T }>): Promise<{ resultat: T; instantane: Instantane | null }> {
  const base = `repos/${depot}/git`;
  const envoyes = new Map<string, string>();
  for (let essai = 0; ; essai++) {
    const tete = await demander(pont, 'GET', `${base}/ref/heads/main`);
    if (tete.hors_ligne) throw new Souci('hors_ligne', t.depot.ilFautConnexionPourPublier);
    const parent = tete.corps.object.sha as string;
    const arbreParent = (await demander(pont, 'GET', `${base}/commits/${parent}`)).corps.tree.sha as string;
    const arbre = lireArbre((await demander(pont, 'GET', `${base}/trees/${arbreParent}?recursive=1`)).corps);
    const lire = async (chemin: string) => { const n = arbre.get(chemin); if (!n) throw new Souci('introuvable', t.depot.absentDepot(chemin)); return pont.texte(n.sha, depot); };
    const { changements, resultat } = await faire({ arbre, lire });

    const entrees: { path: string; mode: '100644'; type: 'blob'; sha?: string | null; content?: string }[] = [];
    for (const [path, c] of changements) {
      const commun = { path, mode: '100644', type: 'blob' } as const;
      if (c === null) { if (arbre.has(path)) entrees.push({ ...commun, sha: null }); }
      else if ('texte' in c) { if (arbre.get(path)?.sha !== await empreinte(c.texte)) entrees.push({ ...commun, content: c.texte }); }
      else if ('sha' in c) { if (arbre.get(path)?.sha !== c.sha) entrees.push({ ...commun, sha: c.sha }); }
      else {
        let sha = envoyes.get(c.base64);
        if (!sha) { sha = (await demander(pont, 'POST', `${base}/blobs`, { content: c.base64, encoding: 'base64' })).corps.sha as string; envoyes.set(c.base64, sha); }
        if (arbre.get(path)?.sha !== sha) entrees.push({ ...commun, sha });
      }
    }
    if (!entrees.length) return { resultat, instantane: null };
    const nouvel = (await demander(pont, 'POST', `${base}/trees`, { base_tree: arbreParent, tree: entrees })).corps.sha as string;
    const commit = (await demander(pont, 'POST', `${base}/commits`, { message, tree: nouvel, parents: [parent] })).corps.sha as string;
    try { await demander(pont, 'PATCH', `${base}/refs/heads/main`, { sha: commit, force: false }); }
    catch (e) {
      if (e instanceof Souci && e.genre === 'conflit' && essai < 4) continue;
      throw e;
    }
    const r = await demander(pont, 'GET', `${base}/trees/${nouvel}?recursive=1`);
    const neuf = lireArbre(r.corps);
    return { resultat, instantane: neuf.has('catalogue.json') ? { arbre: neuf, ...await lireCatalogue(pont, depot, neuf), horsLigne: false, date: r.date } : null };
  }
}
