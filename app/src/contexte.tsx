import { t } from '../../noyau/textes.ts';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Entree } from '../../noyau/types.ts';
import { demanderAcces, type Acces } from './coeur/acces.ts';
import { verifierMaj } from './coeur/maj.ts';
import type { Archive, Coffre } from './coeur/archive.ts';
import type { Instantane } from './coeur/depot.ts';
import { souci, type Avancement, type Connexion, type Pont, type Souci } from './coeur/pont.ts';

export interface Avis { id: number; texte: string; genre: 'info' | 'erreur'; action?: { nom: string; faire: () => void } }
interface Contexte {
  pont: Pont;
  connexion: Connexion;
  reconnecter: () => Promise<void>;
  archive: Archive;
  /** Présent si la bibliothèque est chiffrée : appareils, historique, corbeille, sous-rayons. */
  coffre: Coffre | null;
  /** Une petite donnée partagée entre les appareils, comme une case cochée. Publiée cinq secondes après le dernier changement. */
  petit: (cle: string) => unknown;
  poserPetit: (cle: string, valeur: unknown) => void;
  etat: Instantane | null;
  erreur: Souci | null;
  chargement: boolean;
  /** Les droits et la fin du jeton, une fois que GitHub a répondu. */
  acces: Acces | null;
  rafraichir: () => Promise<void>;
  appliquer: (i: Instantane | null) => void;
  avis: (texte: string, genre?: Avis['genre'], action?: Avis['action']) => void;
  avancements: Record<string, Avancement>;
  /** Un travail long dont on montre l'avancement, sous ce nom. */
  suivreTravail: <T>(id: string, faire: () => Promise<T>) => Promise<T>;
  /** Lance un transfert suivi : barre de progression, annulation, avis final. */
  transferer: (id: string, faire: () => Promise<string>, fini: string) => Promise<void>;
}
const C = createContext<Contexte | null>(null);
export const useBabel = () => useContext(C)!;

/** L'image d'une fiche : son adresse affichable, ou `null` si elle manque. */
export function useImages() {
  const { archive, etat } = useBabel();
  return useCallback((e: Pick<Entree, 'categorie' | 'id' | 'jeton'>, nom: string) => archive.image(e, nom), [archive, etat]); // eslint-disable-line
}

export function Fournisseur({ pont, archive, connexion, reconnecter, children }: { pont: Pont; archive: Archive; connexion: Connexion; reconnecter: () => Promise<void>; children: ReactNode }) {
  const [etat, setEtat] = useState<Instantane | null>(null);
  const [erreur, setErreur] = useState<Souci | null>(null);
  const [chargement, setChargement] = useState(false);
  const [acces, setAcces] = useState<Acces | null>(null);
  const [listeAvis, setAvis] = useState<Avis[]>([]);
  const [avancements, setAvancements] = useState<Record<string, Avancement>>({});
  const n = useRef(0), vuLe = useRef(Date.now());

  const avis = useCallback<Contexte['avis']>((texte, genre = 'info', action) => {
    const id = ++n.current;
    // Un petit écran ne montre que le dernier message.
    setAvis((l) => [...(pont.telephone ? [] : l.slice(-2)), { id, texte, genre, ...(action ? { action } : {}) }]);
    setTimeout(() => setAvis((l) => l.filter((a) => a.id !== id)), genre === 'erreur' ? 12_000 : 7000);
  }, [pont]);

  const rafraichir = useCallback(async () => {
    setChargement(true);
    try { setEtat(await archive.charger()); setErreur(null); }
    catch (e) { setErreur(souci(e)); }
    finally { setChargement(false); }
    void demanderAcces(pont).then(setAcces, () => {});
    verifierMaj(pont);
  }, [pont, archive]);

  useEffect(() => {
    let vivant = true;
    // D'abord ce qui est en cache, pour s'afficher tout de suite ; puis la version fraîche.
    archive.charger(true).then((i) => { if (vivant) setEtat((x) => x ?? i); }).catch(() => {}).finally(() => { if (vivant) void rafraichir(); });
    return () => { vivant = false; };
  }, [archive, rafraichir]);

  // Revenir sur l'app, sur le PC comme sur le téléphone, montre ce qui a été modifié ailleurs entre-temps.
  useEffect(() => {
    const revenir = () => {
      if (document.visibilityState !== 'visible' || Date.now() - vuLe.current < 15_000) return;
      vuLe.current = Date.now(); void rafraichir();
    };
    addEventListener('focus', revenir); document.addEventListener('visibilitychange', revenir);
    return () => { removeEventListener('focus', revenir); document.removeEventListener('visibilitychange', revenir); };
  }, [rafraichir]);

  useEffect(() => pont.suivre((a) => setAvancements((x) => (x[a.id] ? { ...x, [a.id]: a } : x))), [pont]);

  const suivreTravail = useCallback(async <T,>(id: string, faire: () => Promise<T>) => {
    setAvancements((x) => ({ ...x, [id]: { id, recu: 0, total: null } }));
    try { return await faire(); } finally { setAvancements(({ [id]: _, ...reste }) => reste); }
  }, []);
  const transferer = useCallback<Contexte['transferer']>(async (id, faire, fini) => {
    try {
      const chemin = await suivreTravail(id, faire);
      avis(fini, 'info', { nom: t.app.montrer, faire: () => void pont.montrer(chemin).catch((e) => avis(souci(e).message, 'erreur')) });
    } catch (e) {
      const s = souci(e);
      avis(s.message, s.genre === 'annule' ? 'info' : 'erreur');
    }
  }, [avis, pont, suivreTravail]);

  const [enAttente, setEnAttente] = useState<Record<string, unknown>>({});
  const attente = useRef(enAttente), minuterie = useRef<ReturnType<typeof setTimeout>>(undefined);
  const envoyerPetits = useCallback(async () => {
    clearTimeout(minuterie.current);
    const lot = attente.current;
    if (!archive.coffre || !Object.keys(lot).length) return;
    try {
      setEtat(await archive.coffre.publier(Object.entries(lot).map(([cle, valeur]) => ({ type: 'petit', cle, valeur }))));
      // Ce qui a encore changé pendant l'envoi partira avec le suivant.
      attente.current = Object.fromEntries(Object.entries(attente.current).filter(([c, v]) => lot[c] !== v));
      setEnAttente(attente.current);
    } catch { minuterie.current = setTimeout(() => void envoyerPetits(), 60_000); }
  }, [archive]);
  const poserPetit = useCallback((cle: string, valeur: unknown) => {
    attente.current = { ...attente.current, [cle]: valeur }; setEnAttente(attente.current);
    clearTimeout(minuterie.current); minuterie.current = setTimeout(() => void envoyerPetits(), 5000);
  }, [envoyerPetits]);
  const petit = useCallback((cle: string) => (cle in enAttente ? enAttente[cle] : etat?.chiffree?.petits[cle]), [enAttente, etat]);
  useEffect(() => {
    const partir = () => { if (document.visibilityState === 'hidden') void envoyerPetits(); };
    document.addEventListener('visibilitychange', partir);
    return () => { document.removeEventListener('visibilitychange', partir); void envoyerPetits(); };
  }, [envoyerPetits]);

  const valeur = useMemo(() => ({ archive, coffre: archive.coffre ?? null, petit, poserPetit, pont, connexion, reconnecter, etat, erreur, chargement, acces, rafraichir, appliquer: (i: Instantane | null) => { if (i) { vuLe.current = Date.now(); setEtat(i); setErreur(null); } }, avis, avancements, suivreTravail, transferer }),
    [archive, petit, poserPetit, pont, connexion, reconnecter, etat, erreur, chargement, acces, rafraichir, avis, avancements, suivreTravail, transferer]);
  return (
    <C.Provider value={valeur}>
      {children}
      <div className="avis-pile" role="status" aria-live="polite">
        {listeAvis.map((a) => (
          <div key={a.id} className={`avis ${a.genre}`}>
            <span>{a.texte}</span>
            {a.action && <button type="button" onClick={a.action.faire}>{a.action.nom}</button>}
            <button type="button" className="fermer" aria-label={t.app.fermer} onClick={() => setAvis((l) => l.filter((x) => x.id !== a.id))}>×</button>
          </div>
        ))}
      </div>
    </C.Provider>
  );
}
