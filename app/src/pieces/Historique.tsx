import { useState } from 'react';
import { differences } from '../../../noyau/diff.ts';
import { composer, decouper } from '../../../noyau/fiche.ts';
import { langue, t } from '../../../noyau/textes.ts';
import type { Lue, Version } from '../coeur/archive.ts';
import { souci } from '../coeur/pont.ts';
import { useBabel } from '../contexte.tsx';

/** Le même texte, écrit comme Babel l'écrit : seules les vraies différences ressortent. */
const net = (x: string) => { const { donnees, guide } = decouper(x); return composer(donnees, guide); };
const quand = (d: number) => new Date(d * 1000).toLocaleString(langue, { dateStyle: 'long', timeStyle: 'short' });

/** Les versions d'avant : ce qui a changé depuis, et de quoi y revenir. */
export function Historique({ lue }: { lue: Lue }) {
  const { etat, coffre, appliquer, avis } = useBabel(), [vue, setVue] = useState<Lue | null>(null), [occupe, setOccupe] = useState('');
  const appareil = (id: string) => etat!.chiffree!.appareils.find((a) => a.id === id)?.nom ?? t.historique.appareilRetire;
  const e = lue.entree;
  const essayer = async (quoi: string, f: () => Promise<void>) => { setOccupe(quoi); try { await f(); } catch (x) { avis(souci(x).message, 'erreur'); } finally { setOccupe(''); } };
  const ouvrir = (v: Version) => (vue?.version === v.jeton ? setVue(null) : void essayer(v.jeton, async () => setVue(await coffre!.version(e.id, v.jeton, e.categorie))));
  return <details className="historique">
    <summary>{t.historique.titre}</summary>
    {!lue.avant.length ? <p>{t.historique.aucune}</p> : <ul className="lignes">{lue.avant.map((v) => (
      <li key={v.jeton}>
        <div><strong>{t.historique.par(quand(v.date), appareil(v.appareil))}</strong></div>
        <button type="button" className="bouton petit" disabled={!!occupe} aria-expanded={vue?.version === v.jeton} onClick={() => ouvrir(v)}>{occupe === v.jeton ? t.historique.lecture : t.historique.comparer}</button>
        {vue?.version === v.jeton && <div className="confirmer">
          {net(vue.texte) === net(lue.texte) ? <p>{t.historique.memeTexte}</p> : <><p>{t.historique.depuis}</p><pre className="diff">{differences(net(vue.texte), net(lue.texte)).map((m, i) => (m.genre === 'egal' ? <span key={i}>{m.texte}</span> : m.genre === 'moins' ? <del key={i}>{m.texte}</del> : <ins key={i}>{m.texte}</ins>))}</pre></>}
          <p>{t.historique.imagesFichiers(vue.images.length, vue.fichiers.length)}</p>
          <div className="actions"><button type="button" className="bouton" disabled={!!occupe} onClick={() => void essayer('revenir', async () => { appliquer(await coffre!.revenir(e, vue)); setVue(null); avis(t.historique.retour(quand(v.date))); })}>{t.historique.revenir}</button></div>
        </div>}
      </li>))}</ul>}
  </details>;
}
