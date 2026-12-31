import { t } from '../../noyau/textes.ts';
import { Plus, Search, Settings } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import icone from './images/icone.png';
import { archiveChiffree, archiveClaire, type Archive } from './coeur/archive.ts';
import { examiner, type EtatDepot } from './coeur/amorce.ts';
import { jour } from './coeur/format.ts';
import { expireBientot } from './coeur/acces.ts';
import { noter } from './coeur/journal.ts';
import { useMaj } from './coeur/maj.ts';
import { souci, type Connexion as EtatConnexion, type Pont, type Souci } from './coeur/pont.ts';
import { Fournisseur, useBabel } from './contexte.tsx';
import { Accueil } from './pages/Accueil.tsx';
import { Appareils } from './pages/Appareils.tsx';
import { CreerCoffre, OuvrirCoffre } from './pages/Coffre.tsx';
import { Conversion } from './pages/Conversion.tsx';
import { Corbeille } from './pages/Corbeille.tsx';
import { Connexion } from './pages/Connexion.tsx';
import { Edition } from './pages/Edition.tsx';
import { Fiche } from './pages/Fiche.tsx';
import { Parcours } from './pages/Parcours.tsx';
import { Reglages } from './pages/Reglages.tsx';
import { Resultats } from './pages/Resultats.tsx';
import { Filet } from './pieces/Filet.tsx';
import { aller, useHautDePage, useRoute, versRecherche } from './route.ts';

export function App({ pont }: { pont: Pont }) {
  const [c, setC] = useState<EtatConnexion | null>(null);
  const [erreur, setErreur] = useState('');
  const lire = useCallback(async () => { try { setC(await pont.connexion()); } catch (x) { setErreur(souci(x).message); } }, [pont]);
  useEffect(() => { void lire(); }, [lire]);
  if (erreur) return <main className="vide"><p className="erreur">{erreur}</p></main>;
  if (!c) return null;
  if (!c.connecte) return <Connexion pont={pont} etat={c} fini={lire} />;
  return <Ouverture key={c.depot} pont={pont} connexion={c} reconnecter={lire} />;
}

const CLAIRE = 'babel.claire';
/** Une bibliothèque en clair s'ouvre comme avant. Une archive chiffrée demande sa clé, une seule fois par appareil. */
function Ouverture({ pont, connexion, reconnecter }: { pont: Pont; connexion: EtatConnexion; reconnecter: () => Promise<void> }) {
  const [archive, setArchive] = useState<Archive | 'fermee' | null>(() => (localStorage.getItem(CLAIRE) === connexion.depot ? archiveClaire(pont, connexion.depot) : null));
  const [erreur, setErreur] = useState<Souci | null>(null);
  const regarder = useCallback(async () => {
    setErreur(null);
    try {
      const e = await pont.moteur('etat') as { genre: 'chiffree' | 'autre'; ouverte: boolean };
      localStorage.removeItem(CLAIRE);
      setArchive(e.genre === 'autre' ? archiveClaire(pont, connexion.depot) : e.ouverte ? archiveChiffree(pont) : 'fermee');
    } catch (x) { setErreur(souci(x)); }
  }, [pont, connexion.depot]);
  useEffect(() => { if (!archive) void regarder(); }, []); // eslint-disable-line
  if (archive === 'fermee') return <OuvrirCoffre pont={pont} connexion={connexion} fini={regarder} changer={() => void pont.deconnecter().then(reconnecter)} />;
  if (archive) return <Fournisseur pont={pont} archive={archive} connexion={connexion} reconnecter={reconnecter}><Cadre ouvrir={regarder} /></Fournisseur>;
  if (!erreur) return <main className="vide"><p role="status">{t.app.ouvertureDe(connexion.depot)}</p></main>;
  return <main className="vide">
    <h1>{t.app.archiveNeOuvrePas}</h1><p className="erreur" role="alert">{erreur.message}</p>
    <div className="actions centre"><button type="button" className="bouton fort" onClick={() => void regarder()}>{t.app.reessayer}</button><button type="button" className="bouton" onClick={() => void pont.deconnecter().then(reconnecter)}>{t.app.changerCompteOuDepot}</button></div>
  </main>;
}

/** Entrée ouvre le premier résultat. Appuyée plus vite que la recherche, elle attend sa réponse. */
function ouvrirPremier(essais = 120) {
  if (essais && document.querySelector('main.resultats[aria-busy=\'true\']')) return void requestAnimationFrame(() => ouvrirPremier(essais - 1));
  document.querySelector<HTMLElement>('.cartes a')?.click();
}

function Cadre({ ouvrir }: { ouvrir: () => Promise<void> }) {
  const { etat, erreur, chargement, rafraichir, connexion, pont, reconnecter, acces, coffre, appliquer } = useBabel(), { nouvelle } = useMaj();
  const route = useRoute();
  useHautDePage(route);
  useEffect(() => { noter('page', route.page || 'accueil'); }, [route.page]);
  // Retenu pour démarrer la prochaine fois sans rien demander, même hors ligne.
  useEffect(() => { if (etat && !coffre) localStorage.setItem(CLAIRE, connexion.depot); }, [etat, coffre, connexion.depot]);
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
    : route.page === 'nouveau' || route.page === 'modifier' ? <Edition key={`${route.page}/${route.id}`} route={route} /> : route.page === 'reglages' ? <Reglages /> : route.page === 'conversion' ? <Conversion /> : coffre && route.page === 'appareils' ? <Appareils /> : coffre && route.page === 'corbeille' ? <Corbeille /> : <Accueil />;
  return <>
    <header className="barre">
      <a className="marque" href="#/"><img src={icone} alt="" />{t.app.babel}</a>
      <div className="chercher"><Search aria-hidden="true" /><input ref={champ} type="search" value={saisie} placeholder={t.app.chercherFicheSujet} aria-label={t.app.chercher} onChange={(e) => chercher(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter') requestAnimationFrame(() => ouvrirPremier()); if (e.key === 'ArrowDown') { e.preventDefault(); (document.querySelector('.cartes a') as HTMLElement | null)?.focus(); } if (e.key === 'Escape') chercher(''); }} /></div>
      <nav><a className="bouton" href="#/nouveau"><Plus aria-hidden="true" />{t.app.ajouter}</a><a href="#/reglages"><Settings aria-hidden="true" /><span>{t.app.reglages}</span>{nouvelle && <span className="point" role="img" aria-label={t.maj.disponible(nouvelle.version)} title={t.maj.disponible(nouvelle.version)} />}</a></nav>
    </header>
    {etat?.horsLigne && <p className="bandeau" role="status">{t.app.horsLigneVersionLue(jour(etat.date * 1000))}{' '}<button type="button" className="texte" disabled={chargement} onClick={() => void rafraichir()}>{t.app.reessayer}</button></p>}
    {etat?.chiffree?.recul && <p className="bandeau erreur" role="alert">{t.coffre.recul(...etat.chiffree.recul)}{' '}<button type="button" className="texte" onClick={() => void coffre!.demander('accepter').then(appliquer)}>{t.coffre.accepterRecul}</button></p>}
    {erreur && etat && <p className="bandeau erreur" role="alert">{erreur.message} {erreur.genre === 'jeton' ? <button type="button" className="texte" onClick={() => void pont.deconnecter(true).then(reconnecter)}>{t.app.seReconnecter}</button> : erreur.genre === 'ferme' ? <button type="button" className="texte" onClick={() => void pont.moteur('fermer').then(ouvrir)}>{t.coffre.rouvrir}</button> : <button type="button" className="texte" disabled={chargement} onClick={() => void rafraichir()}>{t.app.reessayer}</button>}</p>}
    {expireBientot(acces, Date.now()) && !erreur && <p className="bandeau" role="status">{t.acces.finBientot(jour(acces!.expire!))} <button type="button" className="texte" onClick={() => void pont.ouvrir('https://github.com/settings/personal-access-tokens')}>{t.acces.renouveler}</button></p>}
    {!route.page && !!etat?.illisibles.length && <div className="bandeau" role="status">{t.app.pagesEnErreur(etat.illisibles.length)}
      <ul>{etat.illisibles.map((x) => <li key={x.chemin}><button type="button" className="texte" onClick={() => void pont.ouvrir(`https://github.com/${connexion.depot}/blob/main/${x.chemin}`)}>{x.chemin}</button> : {x.message}</li>)}</ul></div>}
    {page ? <Filet key={`${route.page}/${route.id}`}>{page}</Filet> : (erreur ? <Bloque ouvrir={ouvrir} /> : <main className="vide"><p role="status">{t.app.ouvertureDe(connexion.depot)}</p></main>)}
  </>;
}

/** L'archive n'a pas pu être lue : dépôt vide à transformer en Babel, jeton refusé ou GitHub injoignable. */
function Bloque({ ouvrir }: { ouvrir: () => Promise<void> }) {
  const { pont, connexion, erreur, rafraichir, reconnecter, chargement } = useBabel();
  const [depot, setDepot] = useState<EtatDepot | null>(null);
  const douteux = erreur?.genre === 'introuvable' || erreur?.genre === 'conflit';
  useEffect(() => { if (douteux) examiner(pont, connexion.depot).then(setDepot, () => {}); }, [douteux, pont, connexion.depot]);
  if (depot === 'vide') return <CreerCoffre pont={pont} connexion={connexion} fini={ouvrir} changer={() => void pont.deconnecter().then(reconnecter)} />;
  return (
    <main className="vide">
      <h1>{t.app.archiveNeOuvrePas}</h1>
      <p className="erreur" role="alert">{depot === 'autre' ? t.app.depotContientAutreChoseQu(connexion.depot) : erreur!.message}</p>
      <div className="actions centre"><button type="button" className="bouton fort" disabled={chargement} onClick={() => void rafraichir()}>{t.app.reessayer}</button><button type="button" className="bouton" onClick={() => void pont.deconnecter().then(reconnecter)}>{t.app.changerCompteOuDepot}</button></div>
    </main>
  );
}
