import { useState } from 'react';
import { t } from '../../../noyau/textes.ts';
import { useBabel } from '../contexte.tsx';
import type { Retiree } from '../coeur/archive.ts';
import { souci } from '../coeur/pont.ts';
import { Entree } from '../pieces/Decor.tsx';
import { aller } from '../route.ts';

export function Corbeille() {
  const { etat, coffre, appliquer, avis } = useBabel();
  const { corbeille, garde } = etat!.chiffree!, [efface, setEfface] = useState(''), [occupe, setOccupe] = useState('');
  const essayer = async (j: string, f: () => Promise<void>) => { setOccupe(j); try { await f(); } catch (x) { avis(souci(x).message, 'erreur'); } finally { setOccupe(''); } };
  const remettre = (r: Retiree) => essayer(r.carte.jeton!, async () => {
    // Son nom a pu être repris entre-temps, ici ou depuis un autre appareil : elle revient alors avec un numéro.
    const rendre = async (fiches: { id: string }[]) => {
      const pris = new Set(fiches.map((e) => e.id));
      let id = r.carte.id;
      for (let n = 2; pris.has(id); n++) id = `${r.carte.id}-${n}`;
      appliquer(await coffre!.publier([{ type: 'remettre', jeton: r.carte.jeton!, ...(id !== r.carte.id ? { id } : {}) }]));
      return id;
    };
    const id = await rendre(etat!.catalogue.entrees).catch(async (x) => { if (souci(x).genre !== 'existe') throw x; return rendre((await coffre!.demander('charger')).catalogue.entrees); });
    avis(id === r.carte.id ? t.corbeille.remise(r.carte.titre) : t.corbeille.remiseSousNom(r.carte.titre, id), 'info', { nom: t.app.montrer, faire: () => aller(`fiche/${id}`) });
  });
  return (
    <main className="reglages">
      <Entree salle="archives"><p className="rayon"><a href="#/reglages">{t.appareils.retourReglages}</a></p><h1>{t.corbeille.titre}</h1><p>{t.corbeille.regle(garde.jours)}</p></Entree>
      {!corbeille.length ? <p>{t.corbeille.vide}</p> : <ul className="lignes">{corbeille.map((r) => { const j = r.carte.jeton!, reste = Math.max(1, Math.ceil(garde.jours - (Date.now() / 1000 - r.date) / 86_400)); return (
        <li key={j}>
          <div><strong>{r.carte.titre}</strong><span>{t.corbeille.reste(reste)}</span></div>
          <button type="button" className="bouton petit" disabled={!!occupe} aria-label={t.corbeille.remettreX(r.carte.titre)} onClick={() => void remettre(r)}>{t.corbeille.remettre}</button>
          <button type="button" className="bouton petit" disabled={!!occupe} aria-label={t.corbeille.effacerX(r.carte.titre)} onClick={() => setEfface(j)}>{t.corbeille.effacer}</button>
          {efface === j && <div className="confirmer"><p>{t.corbeille.confirmer(r.carte.titre)}</p><div className="actions"><button type="button" className="bouton rouge" disabled={!!occupe} onClick={() => void essayer(j, async () => { appliquer(await coffre!.publier([{ type: 'oublier', jeton: j }])); setEfface(''); })}>{t.corbeille.effacerPourDeBon}</button><button type="button" className="bouton" onClick={() => setEfface('')}>{t.corbeille.annuler}</button></div></div>}
        </li>); })}</ul>}
    </main>
  );
}
