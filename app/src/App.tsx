import { Plus, Search, Settings } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import icone from './images/icone.png';
import { amorcer, examiner, type EtatDepot } from './coeur/amorce.ts';
import { jour } from './coeur/format.ts';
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
  const { etat, erreur, chargement, rafraichir, connexion, pont, reconnecter } = useBabel();
  const route = useRoute();
  useHautDePage(route);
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
      <a className="marque" href="#/"><img src={icone} alt="" />Babel</a>
      <div className="chercher"><Search aria-hidden="true" /><input ref={champ} type="search" value={saisie} placeholder="Chercher une fiche, un sujet…" aria-label="Chercher" onChange={(e) => chercher(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter') (document.querySelector('.cartes a') as HTMLElement | null)?.click(); if (e.key === 'ArrowDown') { e.preventDefault(); (document.querySelector('.cartes a') as HTMLElement | null)?.focus(); } if (e.key === 'Escape') chercher(''); }} /></div>
      <nav><a className="bouton" href="#/nouveau"><Plus aria-hidden="true" />Ajouter</a><a href="#/reglages"><Settings aria-hidden="true" /><span>Réglages</span></a></nav>
    </header>
    {etat?.horsLigne && <p className="bandeau" role="status">Hors ligne. Version lue le {jour(etat.date * 1000)}. <button type="button" className="texte" disabled={chargement} onClick={() => void rafraichir()}>Réessayer</button></p>}
    {erreur && etat && <p className="bandeau erreur" role="alert">{erreur.message} {erreur.genre === 'jeton' ? <button type="button" className="texte" onClick={() => void pont.deconnecter().then(reconnecter)}>Se reconnecter</button> : <button type="button" className="texte" disabled={chargement} onClick={() => void rafraichir()}>Réessayer</button>}</p>}
    {!route.page && !!etat?.illisibles.length && <div className="bandeau" role="status">{etat.illisibles.length > 1 ? `${etat.illisibles.length} pages du dépôt contiennent une erreur et ne s'affichent` : "Une page du dépôt contient une erreur et ne s'affiche"} pas à jour :
      <ul>{etat.illisibles.map((x) => <li key={x.chemin}><button type="button" className="texte" onClick={() => void pont.ouvrir(`https://github.com/${connexion.depot}/blob/main/${x.chemin}`)}>{x.chemin}</button> : {x.message}</li>)}</ul></div>}
    {page ?? (erreur ? <Bloque /> : <main className="vide"><p role="status">Ouverture de {connexion.depot}…</p></main>)}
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
      <h1>Créer mon Babel</h1>
      <p>Le dépôt {connexion.depot} est vide. Babel va y poser son sommaire et ses rayons, prêts à remplir.</p>
      <button type="button" className="bouton fort" disabled={occupe} onClick={() => { setOccupe(true); setRate(''); amorcer(pont, connexion.depot).then(appliquer, (x) => setRate(souci(x).message)).finally(() => setOccupe(false)); }}>{occupe ? 'Création…' : 'Créer mon Babel'}</button>
      {rate && <p className="erreur" role="alert">{rate}</p>}
    </main>
  );
  return (
    <main className="vide">
      <h1>L'archive ne s'ouvre pas</h1>
      <p className="erreur" role="alert">{depot === 'autre' ? `Le dépôt ${connexion.depot} contient autre chose qu'un Babel. Choisir un dépôt vide ou une archive existante.` : erreur!.message}</p>
      <div className="actions centre"><button type="button" className="bouton fort" disabled={chargement} onClick={() => void rafraichir()}>Réessayer</button><button type="button" className="bouton" onClick={() => void pont.deconnecter().then(reconnecter)}>Changer de compte ou de dépôt</button></div>
    </main>
  );
}
