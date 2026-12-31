import { useEffect, useMemo, useRef, useState } from 'react';
import { cleDeVue } from '../../../noyau/parcours.ts';
import type { Catalogue, Vue } from '../../../noyau/types.ts';
import type { Demande } from './recherche.worker.ts';

/** Les fiches qui répondent à `q`, les meilleures d'abord ; `null` tant que la première réponse n'est pas là. Le second résultat dit si la liste répond bien à `q`, ou encore à la saisie d'avant. L'index se met à jour avec les seules fiches changées, et disparaît avec la page. */
export function useRecherche(entrees: Vue[], categories: Catalogue['categories'], q: string): [Vue[] | null, boolean] {
  const ouvrier = useRef<Worker | null>(null), connues = useRef(new Map<string, Vue>()), noms = useRef(categories), n = useRef(0);
  const [reponse, setReponse] = useState<{ q: string; cles: string[] } | null>(null), demandee = useRef('');
  const parCle = useMemo(() => new Map(entrees.map((e) => [cleDeVue(e), e])), [entrees]);
  useEffect(() => () => ouvrier.current?.terminate(), []);
  useEffect(() => {
    if (!q) return;
    let o = ouvrier.current;
    if (!o) {
      o = ouvrier.current = new Worker(new URL('./recherche.worker.ts', import.meta.url), { type: 'module' });
      o.onmessage = ({ data }: MessageEvent<{ n: number; cles: string[] }>) => { if (data.n === n.current) setReponse({ q: demandee.current, cles: data.cles }); };
      connues.current = new Map();
    }
    const dire = (d: Demande) => o.postMessage(d), renommes = noms.current !== categories, avant = connues.current;
    const fiches = [...parCle].filter(([c, e]) => renommes || avant.get(c) !== e).map(([cle, { id, categorie, titre, resume, etiquettes, source, etat }]) => ({ cle, id, categorie, titre, resume, etiquettes, source, etat }));
    const parties = [...avant.keys()].filter((c) => !parCle.has(c));
    if (fiches.length || parties.length) dire({ fiches, parties, categories });
    connues.current = parCle; noms.current = categories; demandee.current = q;
    dire({ q, n: ++n.current });
  }, [q, parCle, categories]);
  const l = useMemo(() => (!q ? entrees : !reponse ? null : reponse.cles.flatMap((c) => parCle.get(c) ?? [])), [q, entrees, reponse, parCle]);
  return [l, !q || reponse?.q === q];
}
