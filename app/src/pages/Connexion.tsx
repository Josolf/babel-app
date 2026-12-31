import { Riche } from '../pieces/Riche.tsx';
import { t } from '../../../noyau/textes.ts';
import { useState } from 'react';
import { MaTour } from '../pieces/Tour.tsx';
import { souci, type Connexion as Etat, type Pont } from '../coeur/pont.ts';

/** GitHub préremplit le nom, la durée et le droit d'écrire : il ne reste qu'à choisir le dépôt. */
const pageJetons = (ou: string) => `https://github.com/settings/personal-access-tokens/new?name=Babel+${ou}&expires_in=365&contents=write`;

export function Connexion({ pont, etat, fini }: { pont: Pont; etat: Etat; fini: () => Promise<void> }) {
  const [jeton, setJeton] = useState('');
  const ancien = etat.depot.endsWith('/babel') ? '' : etat.depot, [depot, setDepot] = useState(ancien);
  const [occupe, setOccupe] = useState(false);
  const [erreur, setErreur] = useState('');
  const [absent, setAbsent] = useState<{ depot: string; gh: boolean; main: boolean } | null>(null);
  const ouvrir = (u: string) => void pont.ouvrir(u).catch((x) => setErreur(souci(x).message));

  async function connecter(gh: boolean, cible = depot.trim()) {
    setOccupe(true); setErreur('');
    try { await pont.connecter(gh ? null : jeton.trim(), cible || undefined); setJeton(''); await fini(); }
    catch (x) {
      const s = souci(x);
      if (s.genre === 'depot_absent') setAbsent({ depot: s.valeur, gh, main: absent?.main ?? false }); else setErreur(s.message);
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
      <h1>{t.connexion.creerMonBabel}</h1>
      <p><Riche de={t.connexion.compteBienConnecteMaisDepot(absent.depot)} avec={[(x) => <code>{x}</code>]} /></p>
      {!absent.main ? <>
        <p>{t.connexion.babelPeutCreerDepotPrive}</p>
        <div className="actions"><button type="button" className="bouton fort" disabled={occupe} onClick={() => void creer()}>{occupe ? t.connexion.creation : t.connexion.creerMonBabel}</button><button type="button" className="bouton" onClick={() => setAbsent(null)}>{t.connexion.utiliserAutreDepot}</button></div>
      </> : <>
        <p>{t.connexion.jetonLimiteNePeutPas}</p>
        <ol>
          <li><Riche de={t.connexion.creerDepotPrive(absent.depot.split('/')[1])} avec={[(x) => <button type="button" className="texte" onClick={() => ouvrir(`https://github.com/new?name=${absent.depot.split('/')[1]}&visibility=private`)}>{x}</button>]} /></li>
          <li><Riche de={t.connexion.donnerJetonAccesDepot} avec={[(x) => <button type="button" className="texte" onClick={() => ouvrir('https://github.com/settings/personal-access-tokens')}>{x}</button>]} /></li>
        </ol>
        <div className="actions"><button type="button" className="bouton fort" disabled={occupe} onClick={() => void connecter(absent.gh, absent.depot)}>{occupe ? t.connexion.verification : t.connexion.estFait}</button><button type="button" className="bouton" onClick={() => setAbsent(null)}>{t.connexion.retour}</button></div>
      </>}
      {erreur && <p className="erreur" role="alert">{erreur}</p>}
    </div></main>
  );
  return (
    <main className="connexion"><MaTour /><div>
      <h1>{t.connexion.babel}</h1>
      <p className="accroche">{t.connexion.toutQueTuVeuxGarder}</p>
      <section>
        <h2>{t.connexion.seConnecterAvecJetonGithub}</h2>
        <ol>
          <li><Riche de={t.connexion.ouvrirPageJetons} avec={[(x) => <button type="button" className="texte" onClick={() => ouvrir(pageJetons(pont.telephone ? 'telephone' : 'PC'))}>{x}</button>]} /></li>
          <li>{t.connexion.dansRepositoryAccessChoisirOnly}{!pont.telephone && <>{' '}<Riche de={t.connexion.ilExistePasEncore} avec={[(x) => <button type="button" className="texte" onClick={() => ouvrir('https://github.com/new?name=babel&visibility=private')}>{x}</button>]} /></>}</li>
          <li>{t.connexion.toutBasGenerateTokenCopier}</li>
        </ol>
        <form onSubmit={(e) => { e.preventDefault(); void connecter(false); }}>
          <label>{t.connexion.jeton}{' '}<input type="password" value={jeton} onChange={(e) => setJeton(e.target.value)} autoComplete="off" spellCheck={false} /></label>
          <details open={!!ancien}><summary>{t.connexion.monDepotNeAppellePas}</summary><label>{t.connexion.depot}{' '}<input value={depot} placeholder="compte/nom-du-depot" onChange={(e) => setDepot(e.target.value)} /></label></details>
          <button type="submit" className="bouton fort" disabled={!jeton.trim() || occupe}>{t.connexion.seConnecter}</button>
        </form>
        <p className="aide">{pont.telephone ? t.connexion.jetonResteTelephoneChiffre : t.connexion.jetonResteDansGestionnaireIdentification}</p>
      </section>
      {etat.gh && <section>
        <h2>{t.connexion.reprendreSessionPc}</h2>
        <p>{t.connexion.githubCliDejaConnectePc}</p>
        <button type="button" className="bouton" disabled={occupe} onClick={() => void connecter(true)}>{occupe ? t.connexion.connexion : t.connexion.continuerAvecSession}</button>
      </section>}
      {erreur && <p className="erreur" role="alert">{erreur}</p>}
    </div></main>
  );
}
