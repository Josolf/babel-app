import { useState } from 'react';
import { t } from '../../../noyau/textes.ts';
import { archiveChiffree } from '../coeur/archive.ts';
import { examiner } from '../coeur/amorce.ts';
import { ancienDepot, recopier, type Avance, type Bilan } from '../coeur/conversion.ts';
import { souci } from '../coeur/pont.ts';
import { useBabel } from '../contexte.tsx';
import { Entree } from '../pieces/Decor.tsx';
import { Riche } from '../pieces/Riche.tsx';
import { aller } from '../route.ts';

/** D'abord un nouveau dépôt, depuis la bibliothèque en clair ; puis la recopie, depuis l'archive chiffrée. */
export function Conversion() {
  const { coffre } = useBabel();
  return <main className="reglages"><Entree salle="securite"><h1>{t.conversion.titre}</h1></Entree>{coffre ? <Recopie /> : <NouveauDepot />}</main>;
}

function NouveauDepot() {
  const { pont, connexion, reconnecter } = useBabel(), [compte, actuel] = connexion.depot.split('/') as [string, string];
  const [nom, setNom] = useState(`${actuel}-archive`), [aLaMain, setALaMain] = useState(false), [occupe, setOccupe] = useState(false), [erreur, setErreur] = useState('');
  const essayer = async (f: () => Promise<void>) => { setOccupe(true); setErreur(''); try { await f(); } catch (x) { const s = souci(x); if (s.genre === 'refuse') setALaMain(true); else setErreur(s.message); } finally { setOccupe(false); } };
  const passer = async (depot: string) => { await pont.changerDepot(depot); ancienDepot.noter(connexion.depot); await reconnecter(); };
  return <section>
    <p>{t.conversion.pourquoi}</p>
    <p>{t.conversion.rienNeChange(connexion.depot)}</p>
    {pont.telephone ? <p>{t.conversion.surPc}</p> : <>
      <label>{t.conversion.nomDepot}{' '}<input value={nom} disabled={occupe || aLaMain} onChange={(e) => setNom(e.target.value.replace(/[^\w.-]/g, '-'))} /></label>
      {!aLaMain ? <button type="button" className="bouton fort" disabled={occupe || !nom || nom === actuel} onClick={() => void essayer(async () => passer(await pont.creerDepot(nom, false).catch(async (x) => {
        // Déjà créé par un essai précédent, et encore vide : autant s'en servir.
        if (souci(x).genre === 'existe' && await examiner(pont, `${compte}/${nom}`) === 'vide') return `${compte}/${nom}`;
        throw x;
      })))}>{occupe ? t.conversion.creation : t.conversion.creer}</button> : <>
        <p>{t.conversion.jetonLimite}</p>
        <ol className="puces">
          <li><Riche de={t.conversion.creerDepot(nom)} avec={[(x) => <button type="button" className="texte" onClick={() => void pont.ouvrir(`https://github.com/new?name=${nom}&visibility=private`)}>{x}</button>]} /></li>
          <li><Riche de={t.conversion.ajouterAuJeton} avec={[(x) => <button type="button" className="texte" onClick={() => void pont.ouvrir('https://github.com/settings/personal-access-tokens')}>{x}</button>]} /></li>
        </ol>
        <button type="button" className="bouton fort" disabled={occupe} onClick={() => void essayer(() => passer(`${compte}/${nom}`))}>{occupe ? t.conversion.verification : t.conversion.cEstFait}</button>
      </>}
    </>}
    {erreur && <p className="erreur" role="alert">{erreur}</p>}
  </section>;
}

function Recopie() {
  const { pont, etat, archive, appliquer, reconnecter } = useBabel();
  const [ancien] = useState(ancienDepot.lire), [avance, setAvance] = useState<Parameters<Avance> | null>(null), [bilan, setBilan] = useState<Bilan | null>(null), [erreur, setErreur] = useState('');
  if (!ancien) return <section><p>{t.conversion.partirDeZero}</p><a className="bouton" href="#/">{t.conversion.voirBibliotheque}</a></section>;
  const lancer = async () => {
    setErreur(''); setBilan(null); setAvance(['lecture', 0, 0]);
    // Une façade à part : ce qui s'affiche ne change qu'à la fin.
    try { const r = await recopier(pont, ancien, archiveChiffree(pont), (...a) => setAvance(a)); setBilan(r.bilan); appliquer(await archive.charger()); if (!r.bilan.ecarts.length) ancienDepot.oublier(); }
    catch (x) { setErreur(souci(x).message); } finally { setAvance(null); }
  };
  if (bilan && !bilan.ecarts.length) return <section>
    <p><strong>{t.conversion.reussie(bilan.fiches, bilan.images, bilan.fichiers)}</strong></p>
    <p>{t.conversion.ensuite(ancien)}</p>
    <a className="bouton fort" href="#/">{t.conversion.voirBibliotheque}</a>
  </section>;
  const [quoi, n, total] = avance ?? ['lecture', 0, 0];
  return <section>
    <h2>{t.conversion.reprendre(ancien)}</h2>
    <p>{t.conversion.rienNeChange(ancien)}</p>
    {avance ? <><p role="status">{quoi === 'lecture' ? t.conversion.lecture(n, total || '…') : quoi === 'envoi' ? t.conversion.envoi : t.conversion.comparaison(n, total)}</p><progress {...(total ? { value: n + (quoi === 'comparaison' ? total : 0), max: total * 2 } : {})} aria-label={t.conversion.titre} /></>
      : <div className="actions">
        <button type="button" className="bouton fort" onClick={() => void lancer()}>{etat!.catalogue.entrees.length || erreur || bilan ? t.conversion.recommencer : t.conversion.lancer}</button>
        <button type="button" className="bouton" onClick={() => { ancienDepot.oublier(); aller(''); }}>{t.conversion.partirDeZero}</button>
        <button type="button" className="bouton" onClick={() => void pont.changerDepot(ancien).then(async () => { ancienDepot.oublier(); aller(''); await reconnecter(); }, (x) => setErreur(souci(x).message))}>{t.conversion.revenir(ancien)}</button>
      </div>}
    {bilan && <><p className="erreur" role="alert">{t.conversion.ecarts(bilan.ecarts.length)}</p><ul className="puces">{bilan.ecarts.slice(0, 50).map((x) => <li key={x}>{x}</li>)}</ul></>}
    {erreur && <p className="erreur" role="alert" style={{ whiteSpace: 'pre-line' }}>{erreur}</p>}
  </section>;
}
