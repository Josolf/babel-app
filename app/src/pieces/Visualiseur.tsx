import { langue, t } from '../../../noyau/textes.ts';
import { useEffect, useRef, useState } from 'react';
import { Souci } from '../coeur/pont.ts';
import type { Vue3D } from './scene3d.ts';

export interface Modele { nom: string; url: string }
export const estModele = (nom: string) => /\.(stl|3mf)$/i.test(nom);
const mm = (n: number) => n.toLocaleString(langue, { maximumFractionDigits: 1 });

/** Le modèle 3D, à tourner et à zoomer. */
export function Visualiseur({ modeles, fermer }: { modeles: Modele[]; fermer: () => void }) {
  const d = useRef<HTMLDialogElement>(null), toile = useRef<HTMLCanvasElement>(null), vue = useRef<Vue3D | null>(null);
  const [i, setI] = useState(0);
  const [etat, setEtat] = useState<{ taille: Vue3D['taille'] } | { erreur: string } | null>(null);
  const m = modeles[i]!;
  useEffect(() => { d.current?.showModal(); toile.current?.focus(); }, []);
  useEffect(() => {
    let vivant = true;
    setEtat(null);
    void (async () => {
      try {
        const [{ montrer }, r] = await Promise.all([import('./scene3d.ts'), fetch(m.url).catch(() => null)]);
        if (!r?.ok) throw new Souci('hors_ligne', t.visualiseur.modelePasPuEtreLu);
        const octets = await r.arrayBuffer();
        if (!vivant || !toile.current) return;
        vue.current = montrer(toile.current, m.nom, octets);
        setEtat({ taille: vue.current.taille });
      } catch (x) { if (vivant) setEtat({ erreur: x instanceof Souci ? x.message : t.visualiseur.modeleNePeutPasAfficher }); }
    })();
    return () => { vivant = false; vue.current?.fermer(); vue.current = null; };
  }, [m.url, m.nom]);
  const touche = (e: React.KeyboardEvent) => {
    const v = vue.current, p = Math.PI / 18;
    const f = { ArrowLeft: () => v?.tourner(-p, 0), ArrowRight: () => v?.tourner(p, 0), ArrowUp: () => v?.tourner(0, -p), ArrowDown: () => v?.tourner(0, p), '+': () => v?.zoomer(0.85), '-': () => v?.zoomer(1.18), Home: () => v?.recentrer() }[e.key];
    if (f) { e.preventDefault(); f(); }
  };
  return (
    <dialog ref={d} className="plein modele" aria-label={t.visualiseur.modele3d(m.nom)} onClose={fermer}>
      <div className="modele-cadre">
        <canvas key={m.url} ref={toile} tabIndex={0} onKeyDown={touche} aria-label={t.visualiseur.vue3dFlechesTournentModele(m.nom)} />
        {!etat && <p role="status">{t.visualiseur.ouvertureDuModele}</p>}
        {etat && 'erreur' in etat && <p role="alert">{etat.erreur}</p>}
      </div>
      <div className="plein-barre">
        {modeles.length > 1 && <label className="modele-choix"><span className="cache">{t.visualiseur.modele}</span><select value={i} onChange={(e) => setI(Number(e.target.value))}>{modeles.map((x, k) => <option key={x.url} value={k}>{x.nom}</option>)}</select></label>}
        <p>{etat && 'taille' in etat ? t.visualiseur.mm(mm(etat.taille[0]), mm(etat.taille[1]), mm(etat.taille[2])) : ''}</p>
        <button type="button" onClick={() => vue.current?.recentrer()} disabled={!etat || 'erreur' in etat}>{t.visualiseur.recentrer}</button>
        <button type="button" onClick={fermer}>{t.visualiseur.fermer}</button>
      </div>
    </dialog>
  );
}
