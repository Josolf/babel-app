import { t } from '../../noyau/textes.ts';
import { Plus, Search, Settings } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import icone from './images/icone.png';
import { amorcer, examiner, type EtatDepot } from './coeur/amorce.ts';
import { jour } from './coeur/format.ts';
import { expireBientot } from './coeur/acces.ts';
import { noter } from './coeur/journal.ts';
import { useMaj } from './coeur/maj.ts';
import { souci, type Connexion as EtatConnexion, type Pont } from './coeur/pont.ts';
import { Fournisseur, useBabel } from './contexte.tsx';
import { MaTour } from './pieces/Tour.tsx';
import { Accueil } from './pages/Accueil.tsx';
import { Connexion } from './pages/Connexion.tsx';
import { Edition } from './pages/Edition.tsx';
import { Fiche } from './pages/Fiche.tsx';
import { Parcours } from './pages/Parcours.tsx';
import { Reglages } from './pages/Reglages.tsx';
import { Resultats } from './pages/Resultats.tsx';
import { aller, useHautDePage, useRoute, versRecherche } from './route.ts';

export function App({ pont }: { pont: Pont }) {
  const [c, setC] = useState<EtatConnexion | null>(null);
  const [erreur, setErreur] = useState('');
  const lire = useCallback(async () => { try { setC(await pont.connexion()); } catch (x) { setErreur(souci(x).message); } }, [pont]);
  useEffect(() => { void lire(); }, [lire]);
  if (erreur) return <main className="vide"><p className="erreur">{erreur}</p></main>;
  if (!c) return null;
  if (!c.connecte) return <Connexion pont={pont} etat={c} fini={lire} />;
  return <Fournisseur key={c.depot} pont={pont} connexion={c} reconnecter={lire}><Cadre /></Fournisseur>;
}

function Cadre() {
  const { etat, erreur, chargement, rafraichir, connexion, pont, reconnecter, acces } = useBabel(), { nouvelle } = useMaj();
  const route = useRoute();
  useHautDePage(route);
  useEffect(() => { noter('page', route.page || 'accueil'); }, [route.page]);
  const champ = useRef<HTMLInputElement>(null);
  const q = route.page === 'recherche' ? route.q.get('q') ?? '' : '';
  const [saisie, setSaisie] = useState(q);
  useEffect(() => { setSaisie(q); }, [q]);
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      const dans = (e.target as HTMLElement).closest?.('input, textarea, select, dialog');
      if ((e.key === 'k' && e.ctrlKey) || (e.key === '/' && !dans)) { e.preventDefault(); champ.current?.focus(); champ.current?.select(); }
    };
    addEventListener('keydown', f);
    return () => removeEventListener('keydown', f);
  }, []);
  const chercher = (v: string) => {
    setSaisie(v);
    const ici = route.page === 'recherche';
    if (v) aller(versRecherche({ ...(ici ? Object.fromEntries(route.q) : {}), q: v }), ici); else if (ici) aller('', false);
  };
  const page = !etat ? null : route.page === 'recherche' ? <Resultats route={route} /> : route.page === 'fiche' ? <Fiche id={route.id} /> : route.page === 'parcours' ? <Parcours id={route.id} />
    : route.page === 'nouveau' || route.page === 'modifier' ? <Edition key={`${route.page}/${route.id}`} route={route} /> : route.page === 'reglages' ? <Reglages /> : <Accueil />;
  return <>
    <header className="barre">
      <a className="marque" href="#/"><img src={icone} alt="" />{t.app.babel}</a>
      <div className="chercher"><Search aria-hidden="true" /><input ref={champ} type="search" value={saisie} placeholder={t.app.chercherFicheSujet} aria-label={t.app.chercher} onChange={(e) => chercher(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter') (document.querySelector('.cartes a') as HTMLElement | null)?.click(); if (e.key === 'ArrowDown') { e.preventDefault(); (document.querySelector('.cartes a') as HTMLElement | null)?.focus(); } if (e.key === 'Escape') chercher(''); }} /></div>
      <nav><a className="bouton" href="#/nouveau"><Plus aria-hidden="true" />{t.app.ajouter}</a><a href="#/reglages"><Settings aria-hidden="true" /><span>{t.app.reglages}</span>{nouvelle && <span className="point" role="img" aria-label={t.maj.disponible(nouvelle.version)} title={t.maj.disponible(nouvelle.version)} />}</a></nav>
    </header>
    {etat?.horsLigne && <p className="bandeau" role="status">{t.app.horsLigneVersionLue(jour(etat.date * 1000))}{' '}<button type="button" className="texte" disabled={chargement} onClick={() => void rafraichir()}>{t.app.reessayer}</button></p>}
    {erreur && etat && <p className="bandeau erreur" role="alert">{erreur.message} {erreur.genre === 'jeton' ? <button type="button" className="texte" onClick={() => void pont.deconnecter().then(reconnecter)}>{t.app.seReconnecter}</button> : <button type="button" className="texte" disabled={chargement} onClick={() => void rafraichir()}>{t.app.reessayer}</button>}</p>}
    {expireBientot(acces, Date.now()) && !erreur && <p className="bandeau" role="status">{t.acces.finBientot(jour(acces!.expire!))} <button type="button" className="texte" onClick={() => void pont.ouvrir('https://github.com/settings/personal-access-tokens')}>{t.acces.renouveler}</button></p>}
    {!route.page && !!etat?.illisibles.length && <div className="bandeau" role="status">{t.app.pagesEnErreur(etat.illisibles.length)}
      <ul>{etat.illisibles.map((x) => <li key={x.chemin}><button type="button" className="texte" onClick={() => void pont.ouvrir(`https://github.com/${connexion.depot}/blob/main/${x.chemin}`)}>{x.chemin}</button> : {x.message}</li>)}</ul></div>}
    {page ?? (erreur ? <Bloque /> : <main className="vide"><p role="status">{t.app.ouvertureDe(connexion.depot)}</p></main>)}
  </>;
}

/** L'archive n'a pas pu être lue : dépôt vide à transformer en Babel, jeton refusé ou GitHub injoignable. */
function Bloque() {
  const { pont, connexion, erreur, appliquer, rafraichir, reconnecter, chargement } = useBabel();
  const [depot, setDepot] = useState<EtatDepot | null>(null);
  const [occupe, setOccupe] = useState(false);
  const [rate, setRate] = useState('');
  const douteux = erreur?.genre === 'introuvable' || erreur?.genre === 'conflit';
  useEffect(() => { if (douteux) examiner(pont, connexion.depot).then(setDepot, () => {}); }, [douteux, pont, connexion.depot]);
  if (depot === 'vide') return (
    <main className="vide">
      <MaTour className="illustre" />
      <h1>{t.app.creerMonBabel}</h1>
      <p>{t.app.depotVideBabelVaY(connexion.depot)}</p>
      <button type="button" className="bouton fort" disabled={occupe} onClick={() => { setOccupe(true); setRate(''); amorcer(pont, connexion.depot).then(appliquer, (x) => setRate(souci(x).message)).finally(() => setOccupe(false)); }}>{occupe ? t.app.creation : t.app.creerMonBabel}</button>
      {rate && <p className="erreur" role="alert">{rate}</p>}
    </main>
  );
  return (
    <main className="vide">
      <h1>{t.app.archiveNeOuvrePas}</h1>
      <p className="erreur" role="alert">{depot === 'autre' ? t.app.depotContientAutreChoseQu(connexion.depot) : erreur!.message}</p>
      <div className="actions centre"><button type="button" className="bouton fort" disabled={chargement} onClick={() => void rafraichir()}>{t.app.reessayer}</button><button type="button" className="bouton" onClick={() => void pont.deconnecter().then(reconnecter)}>{t.app.changerCompteOuDepot}</button></div>
    </main>
  );
}
