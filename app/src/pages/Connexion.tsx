import { useState } from 'react';
import { MaTour } from '../pieces/Tour.tsx';
import { souci, type Connexion as Etat, type Pont } from '../coeur/pont.ts';

/** GitHub préremplit le nom, la durée et le droit d'écrire : il ne reste qu'à choisir le dépôt. */
const pageJetons = (ou: string) => `https://github.com/settings/personal-access-tokens/new?name=Babel+${ou}&expires_in=365&contents=write`;

export function Connexion({ pont, etat, fini }: { pont: Pont; etat: Etat; fini: () => Promise<void> }) {
  const [jeton, setJeton] = useState('');
  const [depot, setDepot] = useState('');
  const [occupe, setOccupe] = useState(false);
  const [erreur, setErreur] = useState('');
  const [absent, setAbsent] = useState<{ depot: string; gh: boolean; main: boolean } | null>(null);
  const ouvrir = (u: string) => void pont.ouvrir(u).catch((x) => setErreur(souci(x).message));

  async function connecter(gh: boolean, cible = depot.trim()) {
    setOccupe(true); setErreur('');
    try { await pont.connecter(gh ? null : jeton.trim(), cible || undefined); setJeton(''); await fini(); }
    catch (x) {
      const s = souci(x);
      if (s.genre === 'depot_absent') setAbsent({ depot: s.message, gh, main: absent?.main ?? false }); else setErreur(s.message);
    } finally { setOccupe(false); }
  }
  async function creer() {
    if (!absent) return;
    setOccupe(true); setErreur('');
    try { const d = await pont.creerDepot(absent.depot.split('/')[1]!, false); await connecter(absent.gh, d); }
    catch (x) { const s = souci(x); if (s.genre === 'refuse') setAbsent({ ...absent, main: true }); else setErreur(s.message); }
    finally { setOccupe(false); }
  }

  if (absent) return (
    <main className="connexion"><MaTour /><div>
      <h1>Créer mon Babel</h1>
      <p>Le compte est bien connecté, mais le dépôt <code>{absent.depot}</code> n'existe pas encore, ou le jeton n'y a pas accès.</p>
      {!absent.main ? <>
        <p>Babel peut le créer : un dépôt privé et vide, sur ton compte GitHub, où ranger tout ce que tu veux garder.</p>
        <div className="actions"><button type="button" className="bouton fort" disabled={occupe} onClick={() => void creer()}>{occupe ? 'Création…' : 'Créer mon Babel'}</button><button type="button" className="bouton" onClick={() => setAbsent(null)}>Utiliser un autre dépôt</button></div>
      </> : <>
        <p>Un jeton limité ne peut pas créer de dépôt. À faire une fois sur GitHub :</p>
        <ol>
          <li><button type="button" className="texte" onClick={() => ouvrir(`https://github.com/new?name=${absent.depot.split('/')[1]}&visibility=private`)}>Créer le dépôt privé « {absent.depot.split('/')[1]} »</button>, avec un README.</li>
          <li><button type="button" className="texte" onClick={() => ouvrir('https://github.com/settings/personal-access-tokens')}>Donner au jeton l'accès à ce dépôt</button>, permission Contents en lecture et écriture.</li>
        </ol>
        <div className="actions"><button type="button" className="bouton fort" disabled={occupe} onClick={() => void connecter(absent.gh, absent.depot)}>{occupe ? 'Vérification…' : "C'est fait"}</button><button type="button" className="bouton" onClick={() => setAbsent(null)}>Retour</button></div>
      </>}
      {erreur && <p className="erreur" role="alert">{erreur}</p>}
    </div></main>
  );
  return (
    <main className="connexion"><MaTour /><div>
      <h1>Babel</h1>
      <p className="accroche">Tout ce que tu veux garder et retrouver, rangé dans un dépôt GitHub qui t'appartient.</p>
      {etat.gh && <section>
        <h2>Reprendre la session de ce PC</h2>
        <p>GitHub CLI est déjà connecté sur ce PC. Babel peut s'en servir, sans rien enregistrer.</p>
        <button type="button" className="bouton fort" disabled={occupe} onClick={() => void connecter(true)}>{occupe ? 'Connexion…' : 'Continuer avec cette session'}</button>
      </section>}
      <section>
        <h2>{etat.gh ? 'Ou avec un jeton' : 'Se connecter avec un jeton GitHub'}</h2>
        <ol>
          <li><button type="button" className="texte" onClick={() => ouvrir(pageJetons(pont.telephone ? 'telephone' : 'PC'))}>Ouvrir la page des jetons</button>. Le nom, la durée et les permissions y sont déjà remplis.</li>
          <li>Dans « Repository access », choisir « Only select repositories », puis le dépôt Babel. {!pont.telephone && <>S'il n'existe pas encore, <button type="button" className="texte" onClick={() => ouvrir('https://github.com/new?name=babel&visibility=private')}>le créer d'abord</button>.</>}</li>
          <li>Tout en bas, « Generate token ». Copier le jeton et le coller ici.</li>
        </ol>
        <form onSubmit={(e) => { e.preventDefault(); void connecter(false); }}>
          <label>Jeton <input type="password" value={jeton} onChange={(e) => setJeton(e.target.value)} autoComplete="off" spellCheck={false} /></label>
          <details><summary>Mon dépôt ne s'appelle pas « babel »</summary><label>Dépôt <input value={depot} placeholder="compte/nom-du-depot" onChange={(e) => setDepot(e.target.value)} /></label></details>
          <button type="submit" className={etat.gh ? 'bouton' : 'bouton fort'} disabled={!jeton.trim() || occupe}>Se connecter</button>
        </form>
        <p className="aide">{pont.telephone ? 'Le jeton reste sur ce téléphone, chiffré.' : "Le jeton reste dans le Gestionnaire d'identification de Windows."}</p>
      </section>
      {erreur && <p className="erreur" role="alert">{erreur}</p>}
    </div></main>
  );
}
