import { useEffect, useState } from 'react';
import { t } from '../../../noyau/textes.ts';
import { useBabel } from '../contexte.tsx';
import { garderBrouillons } from '../coeur/brouillons.ts';
import { jour, octets } from '../coeur/format.ts';
import { chercherMaj, couperMaj, useMaj, VERSION } from '../coeur/maj.ts';
import { souci, type Avancement } from '../coeur/pont.ts';
import { Guide } from './Guide.tsx';

/** Dans Réglages : la nouvelle version et ses nouveautés, ou la version installée et la vérification. */
export function MiseAJour() {
  const { pont, avis } = useBabel(), { nouvelle, coupee, vue } = useMaj();
  const [etape, setEtape] = useState<'' | 'cherche' | 'telecharge' | 'prete' | 'installe'>(''), [erreur, setErreur] = useState(''), [a, setA] = useState<Avancement | null>(null);
  useEffect(() => pont.suivre((x) => { if (x.id === 'maj') setA(x); }), [pont]);

  async function chercher() {
    setEtape('cherche'); setErreur('');
    try { if (!(await chercherMaj(pont))) avis(t.maj.aJour); } catch (x) { setErreur(souci(x).message); } finally { setEtape(''); }
  }
  async function mettreAJour() {
    setErreur('');
    try {
      if (etape !== 'prete') { setEtape('telecharge'); await pont.majTelecharger(); }
      setEtape('installe');
      await garderBrouillons();
      await pont.majInstaller();
    } catch (x) {
      const s = souci(x);
      // Téléchargée et vérifiée : après une autorisation ou un abandon, il ne reste qu'à installer.
      setEtape(s.genre === 'autorisation' || s.genre === 'annule' ? 'prete' : '');
      setErreur(s.message);
    }
  }
  const occupe = etape !== '' && etape !== 'prete';
  return (
    <section>
      <h2>{nouvelle ? t.maj.disponible(nouvelle.version) : t.maj.titre}</h2>
      {nouvelle ? <>
        {nouvelle.notes && <div className="nouveautes"><Guide texte={nouvelle.notes} image={() => null} /></div>}
        <div className="actions"><button type="button" className="bouton fort" disabled={occupe} onClick={() => void mettreAJour()}>{etape === 'telecharge' ? t.maj.telechargement : etape === 'installe' ? t.maj.installation : t.maj.mettreAJour}</button></div>
        {etape === 'telecharge' && <p className="aide" role="status">{a?.total ? t.maj.recu(octets(a.recu), octets(a.total)) : t.maj.telechargement}</p>}
        <p className="aide">{pont.telephone ? t.maj.suiteTelephone : t.maj.suiteWindows}</p>
      </> : <p>{vue ? t.maj.versionVerifiee(VERSION, jour(vue)) : t.maj.version(VERSION)}</p>}
      {erreur && <p className="erreur" role="alert">{erreur}</p>}
      <label className="case"><input type="checkbox" checked={!coupee} onChange={(e) => couperMaj(!e.target.checked)} />{' '}{t.maj.verifierChaqueJour}</label>
      {!nouvelle && <div className="actions"><button type="button" className="bouton" disabled={occupe} onClick={() => void chercher()}>{etape === 'cherche' ? t.maj.verification : t.maj.verifierMaintenant}</button></div>}
    </section>
  );
}
