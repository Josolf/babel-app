import { useLayoutEffect, useSyncExternalStore } from 'react';
import { decoder } from '../../noyau/fiche.ts';

const abonner = (f: () => void) => { addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); };
export interface Route { page: string; id: string; q: URLSearchParams }

export function useRoute(): Route {
  const h = useSyncExternalStore(abonner, () => location.hash);
  const [chemin = '', requete = ''] = h.replace(/^#\/?/, '').split('?');
  const [page = '', ...reste] = chemin.split('/');
  return { page, id: decoder(reste.join('/')), q: new URLSearchParams(requete) };
}
let retour = false;
(window as { navigation?: EventTarget }).navigation?.addEventListener('navigate', (e) => { retour = (e as Event & { navigationType: string }).navigationType === 'traverse'; });
/** Une page ouverte par un lien commence en haut ; avec Retour, on retrouve l'endroit où l'on était. */
export const useHautDePage = ({ page, id }: Route) => useLayoutEffect(() => { if (!retour) window.scrollTo(0, 0); }, [page, id]);
/** Avant de quitter une page : rendre `false` pour rester. */
export function aller(vers: string, remplacer = false): void {
  if (remplacer) { history.replaceState(null, '', `#/${vers}`); dispatchEvent(new HashChangeEvent('hashchange')); }
  else location.hash = `/${vers}`;
}
export const versRecherche = (q: Record<string, string>) => `recherche?${new URLSearchParams(q)}`;
