/** La recherche, à l'écart de l'affichage : taper reste fluide même avec dix mille fiches. */
import type { Catalogue, Entree } from '../../../noyau/types.ts';
import { chercher, preparer, type Index } from '../../../noyau/recherche.ts';

export type Fiche = Pick<Entree, 'id' | 'categorie' | 'titre' | 'resume' | 'etiquettes' | 'source' | 'etat'> & { cle: string };
export type Demande = { fiches: Fiche[]; parties: string[]; categories: Catalogue['categories'] } | { q: string; n: number };

const fiches = new Map<string, Index<Fiche & Entree>[number]>();
onmessage = ({ data: d }: MessageEvent<Demande>) => {
  if ('q' in d) return postMessage({ n: d.n, cles: chercher([...fiches.values()], d.q).map((f) => f.cle) });
  for (const c of d.parties) fiches.delete(c);
  for (const f of preparer(d.fiches as (Fiche & Entree)[], d.categories)) fiches.set(f.entree.cle, f);
};
