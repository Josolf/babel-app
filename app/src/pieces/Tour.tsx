import { t } from '../../../noyau/textes.ts';
import { useEffect, useState, useSyncExternalStore } from 'react';
import donnees from '../images/tours/tours.json';
import { avantChangement, HEURES, heureDuMoment, lireChoix, recolorer, type Heure, type Moment } from '../coeur/tours.ts';

const vues = import.meta.glob<string>('../images/tours/*.png', { eager: true, import: 'default', query: '?url' });
export const STYLES = donnees.styles as Record<string, { aPart?: boolean; chromas: string[] }>;
const PALETTES = donnees.palettes as Record<string, Record<string, Record<string, string>>>;

export interface Tour { style: string; chroma: string }
const nomDeTour = (style: string) => (t.tours as Record<string, string>)[style]!;
export const premierChroma = (style: string) => STYLES[style]!.chromas[0]!;
const lire = () => `${lireChoix(localStorage.getItem('babel.tour'), STYLES)} ${lireHeure()}`;
function lireHeure(): Heure { const h = localStorage.getItem('babel.heure'); return h && Object.hasOwn(HEURES, h) ? h as Heure : 'auto'; }

const abonnes = new Set<() => void>(), prevenir = () => abonnes.forEach((f) => f());
const abonner = (f: () => void) => { abonnes.add(f); return () => { abonnes.delete(f); }; };
export const poserTour = ({ style, chroma }: Tour) => { localStorage.setItem('babel.tour', `${style}/${chroma}`); prevenir(); };
export const poserHeure = (h: Heure) => { localStorage.setItem('babel.heure', h); prevenir(); };

/** Le moment de la journée, suivi tant que la page est ouverte, et relu dès qu'on revient dans l'app. */
function useMaintenant(): Moment {
  const [m, setM] = useState(() => heureDuMoment(new Date().getHours()));
  useEffect(() => {
    let t = 0;
    // Un seul réveil, au prochain changement. Au retour d'une veille, « focus » remet tout à l'heure.
    const voir = () => { const d = new Date(); setM(heureDuMoment(d.getHours())); clearTimeout(t); t = window.setTimeout(voir, avantChangement(d) + 50); };
    voir();
    addEventListener('focus', voir); document.addEventListener('visibilitychange', voir);
    return () => { clearTimeout(t); removeEventListener('focus', voir); document.removeEventListener('visibilitychange', voir); };
  }, []);
  return m;
}

/** La tour et l'heure choisies dans les réglages. */
export function useTour() {
  const [choix, h] = useSyncExternalStore(abonner, lire).split(' ') as [string, Heure], [style, chroma] = choix.split('/') as [string, string], maintenant = useMaintenant();
  return { style, chroma, heure: h, moment: h === 'auto' ? maintenant : h };
}

const faites = new Map<string, Promise<string>>();
/** L'adresse de l'image si elle existe telle quelle, sinon la promesse de l'image recolorée. */
function image(style: string, chroma: string, moment: Moment): string | Promise<string> {
  if (STYLES[style]!.aPart) return vues[`../images/tours/${style}-${chroma}-${moment}.png`]!;
  const base = vues[`../images/tours/${style}-${moment}.png`]!, echanges = PALETTES[`${style}-${moment}`]![chroma]; if (!echanges) return base;
  const cle = `${style}/${chroma}/${moment}`; let p = faites.get(cle);
  if (!p) { p = fetch(base).then(async (r) => URL.createObjectURL(new Blob([recolorer(new Uint8Array(await r.arrayBuffer()), echanges)], { type: 'image/png' }))).catch(() => { faites.delete(cle); return base; }); faites.set(cle, p); }
  return p;
}
export function useImageTour(style: string, chroma: string, moment: Moment): string | undefined {
  const i = image(style, chroma, moment), [prete, setPrete] = useState<{ de: Promise<string>; url: string }>();
  useEffect(() => { let la = true; if (typeof i !== 'string') i.then((url) => { if (la) setPrete({ de: i, url }); }); return () => { la = false; }; }, [i]);
  return typeof i === 'string' ? i : prete?.de === i ? prete.url : undefined;
}

export const VueTour = ({ style, chroma, moment, className }: Tour & { moment: Moment; className?: string }) => <img className={className} src={useImageTour(style, chroma, moment)} alt="" />;
/** La tour choisie, en image. */
export const MaTour = ({ className }: { className?: string }) => <VueTour {...useTour()} className={className} />;

export function ChoixTour() {
  const { style, chroma, heure, moment } = useTour();
  return <>
    <div className="heures" role="group" aria-label={t.decor.heureDuDecor}><h3>{t.decor.heureDuDecor}</h3><div className="onglets">{(Object.keys(HEURES) as Heure[]).map((h) => <button type="button" key={h} aria-pressed={heure === h} onClick={() => poserHeure(h)}>{HEURES[h]}</button>)}</div></div>
    <fieldset className="salles tours chromas"><legend>{t.decor.chroma(nomDeTour(style))}</legend>{STYLES[style]!.chromas.map((c) => <label key={c}><input type="radio" name="chroma" checked={chroma === c} onChange={() => poserTour({ style, chroma: c })} /><VueTour style={style} chroma={c} moment={moment} /><span>{(t.chromas as Record<string, string>)[c]}</span></label>)}</fieldset>
    <fieldset className="salles tours styles"><legend>{t.decor.tourDeAccueil}</legend>{Object.keys(STYLES).map((s) => <label key={s}><input type="radio" name="tour" checked={style === s} onChange={() => poserTour({ style: s, chroma: premierChroma(s) })} /><VueTour style={s} chroma={s === style ? chroma : premierChroma(s)} moment={moment} /><span>{nomDeTour(s)}</span></label>)}</fieldset>
  </>;
}
