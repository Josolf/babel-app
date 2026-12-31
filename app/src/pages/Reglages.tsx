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

export function Reglages() {
  const { pont, connexion, reconnecter, avis, etat, rafraichir, chargement, acces } = useBabel();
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
        <p className="aide">{connexion.origine === 'gh' ? t.reglages.connecteAvecSessionGithubCli : pont.telephone ? t.reglages.connecteAvecJetonChiffreTelephone : t.reglages.connecteAvecJetonGardeDans}</p>
      </section>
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
