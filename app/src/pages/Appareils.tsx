import { useEffect, useRef, useState } from 'react';
import { t } from '../../../noyau/textes.ts';
import { useBabel } from '../contexte.tsx';
import { jour } from '../coeur/format.ts';
import { souci } from '../coeur/pont.ts';
import { Entree } from '../pieces/Decor.tsx';
import { Phrase } from './Coffre.tsx';

interface Invitation { code: string; qr: string[]; fin: number }

const Carre = ({ qr }: { qr: string[] }) => <svg className="qr" viewBox={`-3 -3 ${qr.length + 6} ${qr.length + 6}`} role="img" aria-label={t.appareils.codeQr}><rect x="-3" y="-3" width="100%" height="100%" fill="#fff" /><path fill="#000" d={qr.flatMap((l, y) => [...l].flatMap((c, x) => (c === '1' ? [`M${x} ${y}h1v1h-1z`] : []))).join('')} /></svg>;

/** Qui peut ouvrir la bibliothèque. */
export function Appareils() {
  const { etat, coffre, pont, connexion, appliquer, avis, avancements, suivreTravail } = useBabel();
  const { appareils, moi } = etat!.chiffree!, vrais = appareils.filter((a) => !a.secours);
  const [renomme, setRenomme] = useState<{ id: string; nom: string } | null>(null), [retire, setRetire] = useState('');
  const [occupe, setOccupe] = useState(''), [mots, setMots] = useState(false), [invitation, setInvitation] = useState<Invitation | null>(null);
  const essayer = async (quoi: string, f: () => Promise<void>) => { setOccupe(quoi); try { await f(); } catch (x) { avis(souci(x).message, 'erreur'); } finally { setOccupe(''); } };
  const [vieilleCle, setVieilleCle] = useState(false), a = avancements.rechiffrer;
  return (
    <main className="reglages">
      <Entree salle="securite"><p className="rayon"><a href="#/reglages">{t.appareils.retourReglages}</a></p><h1>{t.appareils.titre}</h1></Entree>
      <section>
        <p>{vrais.length > 1 ? t.appareils.appareils(vrais.length) : t.appareils.unSeul}</p>
        <ul className="lignes">{vrais.map((x) => (
          <li key={x.id}>
            {renomme?.id === x.id ? <form className="ligne" onSubmit={(e) => { e.preventDefault(); void essayer('nom', async () => { appliquer(await coffre!.demander('appareils.renommer', renomme)); setRenomme(null); }); }}>
              <label>{t.appareils.nouveauNom}{' '}<input value={renomme.nom} maxLength={40} autoFocus onChange={(e) => setRenomme({ id: x.id, nom: e.target.value })} /></label>
              <button type="submit" className="bouton" disabled={!!occupe || !renomme.nom.trim()}>{t.appareils.enregistrer}</button>
            </form> : <>
              <div><strong>{x.nom}</strong><span>{x.id === moi ? t.appareils.celuiCi : t.appareils.ajouteLe(jour(x.ajoute * 1000))}</span></div>
              <button type="button" className="bouton petit" aria-label={t.appareils.renommerX(x.nom)} onClick={() => setRenomme({ id: x.id, nom: x.nom })}>{t.appareils.renommer}</button>
              {x.id !== moi && <button type="button" className="bouton petit" aria-label={t.appareils.retirerX(x.nom)} onClick={() => setRetire(x.id)}>{t.appareils.retirer}</button>}
            </>}
            {retire === x.id && <div className="confirmer"><p>{t.appareils.confirmerRetrait(x.nom)}</p><div className="actions">
              <button type="button" className="bouton rouge" disabled={!!occupe} onClick={() => void essayer('retrait', async () => { appliquer(await coffre!.demander('appareils.retirer', { id: x.id })); setRetire(''); setVieilleCle(true); avis(t.appareils.estRetire(x.nom)); })}>{t.appareils.retirerCetAppareil}</button>
              <button type="button" className="bouton" onClick={() => setRetire('')}>{t.appareils.annuler}</button></div></div>}
          </li>))}</ul>
        {vieilleCle && <div className="confirmer"><p>{t.appareils.toutRechiffrer}</p><div className="actions">
          <button type="button" className="bouton" disabled={!!occupe} onClick={() => void essayer('rechiffrer', async () => { appliquer(await suivreTravail('rechiffrer', () => coffre!.demander('rechiffrer', { suivi: 'rechiffrer' }))); setVieilleCle(false); avis(t.appareils.rechiffre); })}>{t.appareils.rechiffrer}</button>
          {a?.total ? <span role="status">{t.appareils.enCours(a.recu, a.total)}</span> : null}</div></div>}
        {!invitation && <button type="button" className="bouton fort" disabled={!!occupe} onClick={() => void essayer('ajout', async () => setInvitation(await pont.moteur('jumelage.creer') as Invitation))}>{t.appareils.ajouter}</button>}
        {invitation && <Inviter i={invitation} fermer={() => { setInvitation(null); void pont.moteur('jumelage.annuler'); }} />}
      </section>
      <section>
        <h2>{t.appareils.motsDeSecours}</h2>
        {!mots ? <><p>{t.appareils.changerMots}</p><button type="button" className="bouton" onClick={() => setMots(true)}>{t.appareils.choisirNouveaux}</button></>
          : <Phrase pont={pont} depot={connexion.depot} commande="phrase.preparer" bouton={[t.coffre.enregistrerPhrase, t.coffre.enregistrement]} occupe={occupe === 'phrase'} renoncer={() => setMots(false)}
            valider={async (m) => { setOccupe('phrase'); try { appliquer(await coffre!.demander('phrase.changer', { mots: m })); setMots(false); avis(t.appareils.motsChanges); } finally { setOccupe(''); } }} />}
      </section>
    </main>
  );
}

/** Montre le code, attend la demande de l'autre appareil, puis fait comparer les chiffres. */
function Inviter({ i, fermer }: { i: Invitation; fermer: () => void }) {
  const { pont, coffre, appliquer, avis } = useBabel();
  const [demande, setDemande] = useState<{ nom: string; chiffres: string } | null>(null), [occupe, setOccupe] = useState(false), fin = useRef(fermer);
  fin.current = fermer;
  useEffect(() => {
    if (demande) return;
    let vivant = true;
    const revoir = async () => {
      try { const d = await pont.moteur('jumelage.attendre') as typeof demande; if (vivant && d) return setDemande(d); }
      catch (x) { if (vivant && souci(x).genre !== 'hors_ligne') { avis(souci(x).message, 'erreur'); return fin.current(); } }
      if (vivant) minuterie = setTimeout(() => void revoir(), 3000);
    };
    let minuterie = setTimeout(() => void revoir(), 3000);
    return () => { vivant = false; clearTimeout(minuterie); };
  }, [demande, pont, avis]);
  if (demande) return <div className="confirmer" role="alert">
    <p>{t.appareils.demande(demande.nom)} {t.appareils.memesChiffres}</p><p className="chiffres">{demande.chiffres}</p>
    <div className="actions"><button type="button" className="bouton fort" disabled={occupe} onClick={() => { setOccupe(true); coffre!.demander('jumelage.accepter').then((e) => { appliquer(e); avis(t.appareils.estAjoute(demande.nom)); fermer(); }, (x) => { avis(souci(x).message, 'erreur'); setOccupe(false); }); }}>{t.appareils.accepter}</button><button type="button" className="bouton" disabled={occupe} onClick={fermer}>{t.appareils.refuser}</button></div>
  </div>;
  return <div className="invitation"><Carre qr={i.qr} /><div><p>{t.appareils.connecterDabord}</p><p className="chiffres code-montre">{i.code.replace(/(.{4})(?=.)/g, '$1-')}</p><p className="aide">{t.appareils.resteMinutes}</p><button type="button" className="bouton" onClick={fermer}>{t.appareils.fermer}</button></div></div>;
}
