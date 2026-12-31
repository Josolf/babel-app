import { useCallback, useState } from 'react';
import { t } from '../../../noyau/textes.ts';
import type { Entree, Etape } from '../../../noyau/types.ts';
import { useBabel } from '../contexte.tsx';
import { Couverture } from './Carte.tsx';

const CLE = 'babel.coches';
const lire = (): Record<string, boolean> => { try { return JSON.parse(localStorage.getItem(CLE) ?? '{}'); } catch { return {}; } };

/** Les cases cochées d'une liste d'étapes. Dans l'archive chiffrée, elles suivent sur tous les appareils ; sinon, elles restent sur celui-ci. */
export function useCoches(id: string): [(f: string) => boolean, (l: string[], v: boolean) => void] {
  const { coffre, petit, poserPetit } = useBabel(), [locales, setLocales] = useState(lire), cle = `coches/${id}`;
  const partagees = coffre ? (petit(cle) as string[] | undefined) ?? [] : [];
  const changer = useCallback((l: string[], v: boolean) => {
    if (coffre) { const n = [...partagees.filter((f) => !l.includes(f)), ...(v ? l : [])]; return poserPetit(cle, n.length ? n : null); }
    const n = lire();
    for (const f of l) if (v) n[`${id}/${f}`] = true; else delete n[`${id}/${f}`];
    localStorage.setItem(CLE, JSON.stringify(n)); setLocales(n);
  }, [coffre, partagees, poserPetit, cle, id]);
  return [(f) => (coffre ? partagees.includes(f) : !!locales[`${id}/${f}`]), changer];
}

export function Etapes({ etapes, coche, cocher, present }: { etapes: Etape[]; coche: (f: string) => boolean; cocher: (l: string[], v: boolean) => void; present: (f: string) => boolean }) {
  const { etat } = useBabel(), parId = new Map(etat!.catalogue.entrees.map((e) => [e.id, e] as const)), toutes = etapes.flatMap((e) => e.fiches);
  return <>
    <ol className="etapes">
      {etapes.map((e, i) => (
        <li key={i}>
          <h2>{e.titre}</h2>
          <ul>{e.fiches.map((f) => { const x = parId.get(f); if (!x) return null; const la = present(f), fait = la || coche(f); return (
            <li key={f} className={fait ? 'faite' : ''}>
              <input type="checkbox" checked={fait} disabled={la} onChange={(v) => cocher([f], v.target.checked)} aria-label={t.etapes.fait(x.titre)} />
              <a href={`#/fiche/${f}`}><Couverture e={x} /><span><strong>{x.titre}</strong><span>{la ? t.parcours.dejaInstallePc : x.resume}</span></span></a>
            </li>); })}</ul>
        </li>
      ))}
    </ol>
    {toutes.some(coche) && <button type="button" className="bouton" onClick={() => cocher(toutes, false)}>{t.parcours.toutDecocher}</button>}
  </>;
}

/** Composer les étapes d'une fiche. */
export function EditerEtapes({ etapes, fiches, change }: { etapes: Etape[]; fiches: Entree[]; change: (l: Etape[]) => void }) {
  const titre = new Map(fiches.map((e) => [e.id, e.titre])), prises = new Set(etapes.flatMap((e) => e.fiches));
  const maj = (i: number, x: Partial<Etape>) => change(etapes.map((e, k) => (k === i ? { ...e, ...x } : e)));
  return <section>
    <h2>{t.etapes.titre}</h2><p className="aide">{t.etapes.aide}</p>
    <ol className="etapes-saisie">{etapes.map((e, i) => <li key={i}>
      <div className="ligne"><label>{t.etapes.nomEtape}{' '}<input value={e.titre} onChange={(x) => maj(i, { titre: x.target.value })} /></label><button type="button" className="bouton" onClick={() => change(etapes.filter((_, k) => k !== i))}>{t.etapes.retirerEtape}</button></div>
      {e.fiches.length > 0 && <p className="etiquettes">{e.fiches.map((f) => <button type="button" key={f} aria-label={t.etapes.retirerFiche(titre.get(f) ?? f)} onClick={() => maj(i, { fiches: e.fiches.filter((x) => x !== f) })}>{titre.get(f) ?? f} ×</button>)}</p>}
      <select value="" aria-label={t.etapes.ajouterFiche} onChange={(x) => { if (x.target.value) maj(i, { fiches: [...e.fiches, x.target.value] }); }}><option value="">{t.etapes.ajouterFiche}</option>{fiches.filter((f) => !prises.has(f.id)).map((f) => <option key={f.id} value={f.id}>{f.titre}</option>)}</select>
    </li>)}</ol>
    <button type="button" className="bouton" onClick={() => change([...etapes, { titre: '', fiches: [] }])}>{t.etapes.ajouterEtape}</button>
  </section>;
}
