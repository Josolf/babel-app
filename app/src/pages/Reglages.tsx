import { MiseAJour } from '../pieces/MiseAJour.tsx';
import { effacerJournal, lireJournal } from '../coeur/journal.ts';
import { Riche } from '../pieces/Riche.tsx';
import { langue, t } from '../../../noyau/textes.ts';
import { useEffect, useState } from 'react';
import { useBabel } from '../contexte.tsx';
import { Entree } from '../pieces/Decor.tsx';
import { ChoixTour } from '../pieces/Tour.tsx';
import { jour, octets } from '../coeur/format.ts';
import { lienPublic, listePartagee, type Partagee } from '../coeur/partage.ts';
import { souci } from '../coeur/pont.ts';

export type Theme = 'auto' | 'clair' | 'sombre';
export const lireTheme = (): Theme => (localStorage.getItem('babel.theme') as Theme) ?? 'sombre';
export function poserTheme(t: Theme) { localStorage.setItem('babel.theme', t); if (t === 'auto') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = t; habiller(t); }
/** Accorde le cadre de la fenêtre, ou les barres du téléphone, au thème choisi. */
function habiller(t: Theme) {
  if ('__TAURI_INTERNALS__' in window) void import('@tauri-apps/api/window').then((w) => w.getCurrentWindow().setTheme(t === 'auto' ? null : t === 'clair' ? 'light' : 'dark')).catch(() => {});
  if ('Android' in window) (window.Android as { appeler(id: number, nom: string, d: string): void }).appeler(0, 'theme', JSON.stringify({ sombre: t === 'auto' ? matchMedia('(prefers-color-scheme: dark)').matches : t === 'sombre' }));
}

/** Ce qui n'existe que dans une archive chiffrée : les appareils, la corbeille et la durée de garde. */
function Chiffree() {
  const { etat, coffre, appliquer, avis } = useBabel(), { appareils, corbeille, garde } = etat!.chiffree!, n = appareils.filter((a) => !a.secours).length;
  const [versions, setVersions] = useState(String(garde.versions)), [jours, setJours] = useState(String(garde.jours)), [occupe, setOccupe] = useState(false);
  const enregistrer = async () => {
    setOccupe(true);
    try { appliquer(await coffre!.publier([{ type: 'petit', cle: 'reglages/historique', valeur: { versions: Number(versions), jours: Number(jours) } }])); avis(t.corbeille.gardeChangee); } catch (x) { avis(souci(x).message, 'erreur'); } finally { setOccupe(false); }
  };
  return <>
    <section><h2>{t.appareils.titre}</h2><p>{n > 1 ? t.appareils.appareils(n) : t.appareils.unSeul}</p><a className="bouton" href="#/appareils">{t.appareils.gerer}</a></section>
    <section><h2>{t.corbeille.titre}</h2><p>{corbeille.length ? t.corbeille.contenu(corbeille.length) : t.corbeille.vide} {t.corbeille.regle(garde.jours)}</p><a className="bouton" href="#/corbeille">{t.corbeille.ouvrir}</a>
      <details><summary>{t.corbeille.garde}</summary><form className="champs" onSubmit={(e) => { e.preventDefault(); void enregistrer(); }}>
        <p className="large aide">{t.corbeille.aideGarde}</p>
        <label>{t.corbeille.versionsParFiche}{' '}<input type="number" min={1} max={500} required value={versions} onChange={(e) => setVersions(e.target.value)} /></label>
        <label>{t.corbeille.joursGardes}{' '}<input type="number" min={1} max={3650} required value={jours} onChange={(e) => setJours(e.target.value)} /></label>
        <div className="large"><button type="submit" className="bouton" disabled={occupe}>{t.corbeille.enregistrer}</button></div>
      </form></details>
    </section>
    <Entretien />
  </>;
}

function Entretien() {
  const { etat, coffre, pont, appliquer, avis, avancements, suivreTravail } = useBabel();
  const [occupe, setOccupe] = useState(''), [abimees, setAbimees] = useState<string[] | null>(null), [confirme, setConfirme] = useState(false), a = avancements.entretien;
  const essayer = async (quoi: string, f: () => Promise<void>) => { setOccupe(quoi); try { await suivreTravail('entretien', f); } catch (x) { avis(souci(x).message, 'erreur'); } finally { setOccupe(''); } };
  const titres = new Map(etat!.catalogue.entrees.map((e) => [e.id, e.titre]));
  return <section><h2>{t.entretien.titre}</h2>
    <p>{t.entretien.aideVerifier}</p>
    <button type="button" className="bouton" disabled={!!occupe} onClick={() => void essayer('verifier', async () => { setAbimees(null); setAbimees((await pont.moteur('verifier', { suivi: 'entretien' }) as { id: string }[]).map((x) => x.id)); })}>{t.entretien.verifier}</button>
    {occupe && a?.total ? <p role="status">{t.entretien.enCours(a.recu, a.total)}</p> : null}
    {abimees && (abimees.length ? <><p className="erreur" role="alert">{t.entretien.abimees(abimees.length)}</p><ul className="puces">{abimees.map((id) => <li key={id}><a href={`#/fiche/${id}`}>{titres.get(id) ?? id}</a></li>)}</ul></> : <p role="status">{t.entretien.toutVaBien}</p>)}
    <details><summary>{t.entretien.exporter}</summary><div className="confirmer"><p>{t.entretien.aideExporter}</p>
      {pont.telephone ? <p>{t.entretien.exporterSurPc}</p> : <div><button type="button" className="bouton" disabled={!!occupe} onClick={() => void essayer('exporter', async () => {
        const r = await pont.exporterClair(t.entretien.choisirDossier, 'entretien'); if (r) avis(t.entretien.exportee(r.fiches), 'info', { nom: t.entretien.ouvrirDossier, faire: () => void pont.montrer(r.chemin) });
      })}>{t.entretien.exporterMaintenant}</button></div>}</div></details>
    {!pont.telephone && <details><summary>{t.entretien.alleger}</summary><div className="confirmer"><p>{t.entretien.aideAlleger}</p>
      {!confirme ? <div><button type="button" className="bouton" disabled={!!occupe} onClick={() => setConfirme(true)}>{t.entretien.alleger}</button></div> : <><p>{t.entretien.confirmer}</p><div className="actions">
        <button type="button" className="bouton rouge" disabled={!!occupe} onClick={() => void essayer('alleger', async () => { appliquer(await coffre!.demander('alleger', { suivi: 'entretien' })); setConfirme(false); avis(t.entretien.allegee); })}>{t.entretien.allegerMaintenant}</button>
        <button type="button" className="bouton" disabled={!!occupe} onClick={() => setConfirme(false)}>{t.entretien.annuler}</button></div></>}</div></details>}
  </section>;
}

export function Reglages() {
  const { pont, connexion, reconnecter, avis, etat, rafraichir, chargement, acces, coffre } = useBabel();
  const [journal, setJournal] = useState('');
  const [theme, setTheme] = useState(lireTheme);
  const [cache, setCache] = useState<number | null>(null);
  const [partagees, setPartagees] = useState<Partagee[]>([]);
  const [brouillons, setBrouillons] = useState<{ cle: string; date: number; fiche: { entete: { titre: string } } }[]>([]);
  useEffect(() => {
    pont.cacheTaille().then(setCache, () => {});
    pont.brouillons().then(setBrouillons, () => {});
    listePartagee(pont, connexion.partage).then(setPartagees, () => {});
  }, [pont, connexion.partage]);
  const essayer = async (f: () => Promise<void>) => { try { await f(); } catch (x) { avis(souci(x).message, 'erreur'); } };
  return (
    <main className="reglages">
      <Entree salle="configurations"><h1>{t.reglages.reglages}</h1></Entree>
      <section><h2>{t.reglages.apparence}</h2><div className="onglets">{(['sombre', 'clair', 'auto'] as Theme[]).map((x) => <button type="button" key={x} aria-pressed={theme === x} onClick={() => { poserTheme(x); setTheme(x); }}>{{ auto: pont.telephone ? t.reglages.commeLeTelephone : t.reglages.commeWindows, clair: t.reglages.claire, sombre: t.reglages.sombre }[x]}</button>)}</div>
        <ChoixTour />
      </section>
      {brouillons.length > 0 && <section><h2>{t.reglages.brouillons}</h2><ul>{brouillons.map((b) => <li key={b.cle}><Riche de={t.reglages.brouillonDu(b.fiche.entete.titre.replace(/[[\]]/g, '') || t.reglages.sansTitre, jour(b.date))} avec={[(x) => <a href={b.cle === 'nouveau' ? '#/nouveau' : `#/modifier/${b.cle}`}>{x}</a>]} /></li>)}</ul></section>}
      {partagees.length > 0 && <section><h2>{t.reglages.fichesPubliques}</h2><ul>{partagees.map((p) => <li key={p.id}><a href={`#/fiche/${p.id}`}>{p.titre}</a> <button type="button" className="texte" onClick={() => void navigator.clipboard.writeText(lienPublic(connexion.partage, p.id)).then(() => avis(t.reglages.lienCopie))}>{t.reglages.copierLeLien}</button></li>)}</ul></section>}
      <section>
        <h2>{t.reglages.archive}</h2>
        <p>{etat && <Riche de={t.reglages.depotDe(connexion.depot, etat.catalogue.entrees.length, new Date(etat.date * 1000).toLocaleString(langue, { dateStyle: 'long', timeStyle: 'short' }))} avec={[(x) => <button type="button" className="texte" onClick={() => void essayer(() => pont.ouvrir(`https://github.com/${connexion.depot}`))}>{x}</button>]} />}</p>
        <div className="actions"><button type="button" className="bouton" disabled={chargement} onClick={() => void rafraichir()}>{chargement ? t.reglages.actualisation : t.reglages.actualiser}</button><button type="button" className="bouton" onClick={() => void essayer(async () => { await pont.deconnecter(); await reconnecter(); })}>{t.reglages.seDeconnecter}</button></div>
        {!coffre && <><p>{t.coffre.encoreEnClair}</p><a className="bouton fort" href="#/conversion">{t.coffre.voirComment}</a></>}
        <p className="aide">{connexion.origine === 'gh' ? t.reglages.connecteAvecSessionGithubCli : pont.telephone ? t.reglages.connecteAvecJetonChiffreTelephone : t.reglages.connecteAvecJetonGardeDans}</p>
      </section>
      {coffre && <Chiffree />}
      <section>
        <h2>{t.acces.titre}</h2>
        {acces?.droits ? <>
          <p>{t.acces.troplarge}</p>
          <ul className="droits">{acces.droits.map((d) => <li key={d}>{(t.droits as Record<string, string>)[d] ?? d}</li>)}</ul>
          <button type="button" className="bouton" onClick={() => void essayer(async () => { await pont.deconnecter(); await reconnecter(); })}>{t.acces.utiliserJetonLimite}</button>
        </> : connexion.origine === 'jeton' && etat && !etat.horsLigne && <p>{t.acces.limite}</p>}
        {acces?.expire && <p>{t.acces.fin(jour(acces.expire))}</p>}
        <p><button type="button" className="texte" onClick={() => void essayer(() => pont.ouvrir('https://github.com/Josolf/babel-app/blob/main/docs/INSTALLER.md#protéger-son-compte-github'))}>{t.acces.protegerCompte}</button></p>
      </section>
      <section>
        <h2>{t.reglages.lectureHorsLigne}</h2>
        <p>{t.reglages.fichesDejaOuvertesRestentLisibles(cache === null ? '…' : octets(cache))}</p>
        <button type="button" className="bouton" onClick={() => void essayer(async () => { await pont.cacheVider(); setCache(await pont.cacheTaille()); avis(t.reglages.copiesHorsLigneEffacees); })}>{t.reglages.effacerCesCopies}</button>
      </section>
      <MiseAJour />
      <section>
        <h2>{t.journal.titre}</h2>
        <p>{t.journal.explication}</p>
        <details onToggle={(e) => { if (e.currentTarget.open) setJournal(lireJournal()); }}>
          <summary>{t.journal.lire}</summary>
          <pre className="journal" tabIndex={0}>{journal || t.journal.vide}</pre>
          <div className="actions"><button type="button" className="bouton" disabled={!journal} onClick={() => void navigator.clipboard.writeText(journal).then(() => avis(t.journal.copie))}>{t.journal.copier}</button><button type="button" className="bouton" disabled={!journal} onClick={() => { effacerJournal(); setJournal(''); }}>{t.journal.effacer}</button></div>
        </details>
      </section>
    </main>
  );
}
