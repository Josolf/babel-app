import { t } from '../../../noyau/textes.ts';
import { useCallback, useEffect, useState } from 'react';
import { infosCategorie } from '../../../noyau/categories.ts';
import { vueDeParcours } from '../../../noyau/parcours.ts';
import { salleDe } from '../../../noyau/salles.ts';
import type { Paquet } from '../coeur/pont.ts';
import { souci } from '../coeur/pont.ts';
import { useBabel } from '../contexte.tsx';
import { Couverture } from '../pieces/Carte.tsx';
import { Entree, Vignette } from '../pieces/Decor.tsx';
import { Icone } from '../pieces/Icone.tsx';
import { versRecherche } from '../route.ts';

const CLE = 'babel.coches';
const lire = (): Record<string, boolean> => { try { return JSON.parse(localStorage.getItem(CLE) ?? '{}'); } catch { return {}; } };

export function useCoches(): [Record<string, boolean>, (cles: string[], v: boolean) => void] {
  const [c, setC] = useState(lire);
  const changer = useCallback((cles: string[], v: boolean) => setC(() => { const n = lire(); for (const k of cles) if (v) n[k] = true; else delete n[k]; localStorage.setItem(CLE, JSON.stringify(n)); return n; }), []);
  return [c, changer];
}

export function Parcours({ id }: { id: string }) {
  const { etat, pont, avis } = useBabel();
  const [coches, cocher] = useCoches();
  const [installes, setInstalles] = useState<Paquet[] | null>(null);
  const [recherche, setRecherche] = useState(false);
  const [confirme, setConfirme] = useState(false);
  const p = etat!.catalogue.parcours.find((x) => x.id === id);
  const examiner = useCallback(async () => {
    setRecherche(true);
    try { setInstalles(await pont.wingetInstalles()); } catch (x) { avis(souci(x).message, 'erreur'); } finally { setRecherche(false); }
  }, [pont, avis]);
  useEffect(() => { if (!pont.telephone) void examiner(); }, [examiner, pont]);
  if (!p) return <main className="vide"><Vignette salle="procedures" /><h1>{t.parcours.parcoursIntrouvable}</h1><a className="bouton" href="#/">{t.parcours.retourAAccueil}</a></main>;

  const parId = new Map(etat!.catalogue.entrees.map((e) => [e.id, e]));
  const present = (f: string) => { const s = parId.get(f)?.source; return s?.type === 'winget' && !!installes?.some((i) => i.id.toLowerCase() === s.id.toLowerCase()); };
  const fait = (f: string) => !!coches[`${p.id}/${f}`] || present(f);
  const toutes = p.etapes.flatMap((e) => e.fiches), n = toutes.filter(fait).length;
  const manquants = toutes.flatMap((f) => { const e = parId.get(f); return e?.source.type === 'winget' && !present(f) ? [{ id: e.source.id, titre: e.titre }] : []; });
  return (
    <main className="parcours">
      <Entree salle={salleDe(vueDeParcours(p))}>
        <p className="rayon"><a href={`#/${versRecherche({ categorie: 'procedures' })}`}><Icone de="procedures" />{infosCategorie('procedures').nom}</a></p>
        <h1>{p.titre}</h1>
        <p>{p.resume}</p>
        {!!p.etiquettes?.length && <p className="etiquettes">{p.etiquettes.map((t) => <a key={t} href={`#/${versRecherche({ etiquette: t })}`}>{t}</a>)}</p>}
        <div className="progression"><progress value={n} max={toutes.length} aria-label={t.parcours.progression} /><span>{t.parcours.surFaites(n, toutes.length)}</span></div>
        <div className="actions">
          {!!manquants.length && installes && !confirme && <button type="button" className="bouton fort" onClick={() => setConfirme(true)}>{t.parcours.installerLogicielsManquants(manquants.length)}</button>}
          {!pont.telephone && <button type="button" className="bouton" disabled={recherche} onClick={() => void examiner()}>{recherche ? t.parcours.rechercheLogicielsInstalles : t.parcours.verifierANouveau}</button>}
        </div>
        {confirme && <div className="confirmer"><p>{t.parcours.wingetVaInstallerAccepterLeurs(manquants.map((m) => m.titre).join(', '))}</p><div className="actions"><button type="button" className="bouton fort" onClick={() => { setConfirme(false); void pont.wingetInstaller(manquants.map((m) => m.id)).then(() => avis(t.parcours.installationContinueDansFenetrePowershell), (x) => avis(souci(x).message, 'erreur')); }}>{t.parcours.installer}</button><button type="button" className="bouton" onClick={() => setConfirme(false)}>{t.parcours.annuler}</button></div></div>}
      </Entree>
      <ol className="etapes">
        {p.etapes.map((e) => (
          <li key={e.titre}>
            <h2>{e.titre}</h2>
            <ul>{e.fiches.map((f) => { const x = parId.get(f); if (!x) return null; const la = present(f); return (
              <li key={f} className={fait(f) ? 'faite' : ''}>
                <input type="checkbox" checked={fait(f)} disabled={la} onChange={(v) => cocher([`${p.id}/${f}`], v.target.checked)} aria-label={`${x.titre} : fait`} />
                <a href={`#/fiche/${f}`}><Couverture e={x} /><span><strong>{x.titre}</strong><span>{la ? t.parcours.dejaInstallePc : x.resume}</span></span></a>
              </li>); })}</ul>
          </li>
        ))}
      </ol>
      {toutes.some((f) => coches[`${p.id}/${f}`]) && <button type="button" className="bouton" onClick={() => cocher(toutes.map((f) => `${p.id}/${f}`), false)}>{t.parcours.toutDecocher}</button>}
    </main>
  );
}
