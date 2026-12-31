import { t } from '../../../noyau/textes.ts';
import type { ReactNode } from 'react';
import { LISTE_SALLES, type Salle } from '../../../noyau/salles.ts';

const images = import.meta.glob<string>('../images/salles/*.png', { eager: true, import: 'default', query: '?url' });
/** L'image de chaque salle. */
export const DECORS = Object.fromEntries(LISTE_SALLES.map((s) => [s, images[`../images/salles/${s}.png`]])) as Record<Salle, string>;

export const Vignette = ({ salle }: { salle: Salle }) => <img className="vignette" src={DECORS[salle]} alt="" />;

/** Le haut d'une page, à côté de sa salle. */
export const Entree = ({ salle, children }: { salle: Salle; children: ReactNode }) => <header className="entree"><Vignette salle={salle} /><div>{children}</div></header>;

/** Choix du décor d'une fiche ; vide : l'app choisit d'après le sujet. */
export function ChoixSalle({ valeur, auto, change }: { valeur?: string; auto: Salle; change: (s: Salle | undefined) => void }) {
  return (
    <fieldset className="salles large"><legend>{t.decor.decorTantQueFichePas}</legend>
      <label><input type="radio" name="salle" checked={!valeur} onChange={() => change(undefined)} /><img src={DECORS[auto]} alt="" /><span>{t.decor.automatique}</span></label>
      {LISTE_SALLES.map((s) => <label key={s}><input type="radio" name="salle" checked={valeur === s} onChange={() => change(s)} /><img src={DECORS[s]} alt="" loading="lazy" /><span>{t.salles[s]}</span></label>)}
    </fieldset>
  );
}
