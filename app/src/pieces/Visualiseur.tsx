import { useEffect, useRef, useState } from 'react';
import type { Vue3D } from './scene3d.ts';

export interface Modele { nom: string; url: string }
export const estModele = (nom: string) => /\.(stl|3mf)$/i.test(nom);
const mm = (n: number) => n.toLocaleString('fr', { maximumFractionDigits: 1 });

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
        if (!r?.ok) throw new Error("Ce modèle n'a pas pu être lu. S'il n'a jamais été ouvert ici, il demande une connexion.");
        const octets = await r.arrayBuffer();
        if (!vivant || !toile.current) return;
        vue.current = montrer(toile.current, m.nom, octets);
        setEtat({ taille: vue.current.taille });
      } catch (x) { if (vivant) setEtat({ erreur: x instanceof Error && /^Ce /.test(x.message) ? x.message : "Ce modèle ne peut pas s'afficher. Il reste téléchargeable." }); }
    })();
    return () => { vivant = false; vue.current?.fermer(); vue.current = null; };
  }, [m.url, m.nom]);
  const touche = (e: React.KeyboardEvent) => {
    const v = vue.current, p = Math.PI / 18;
    const f = { ArrowLeft: () => v?.tourner(-p, 0), ArrowRight: () => v?.tourner(p, 0), ArrowUp: () => v?.tourner(0, -p), ArrowDown: () => v?.tourner(0, p), '+': () => v?.zoomer(0.85), '-': () => v?.zoomer(1.18), Home: () => v?.recentrer() }[e.key];
    if (f) { e.preventDefault(); f(); }
  };
  return (
    <dialog ref={d} className="plein modele" aria-label={`Modèle 3D : ${m.nom}`} onClose={fermer}>
      <div className="modele-cadre">
        <canvas key={m.url} ref={toile} tabIndex={0} onKeyDown={touche} aria-label={`${m.nom}, vue en 3D. Les flèches tournent le modèle, plus et moins règlent le zoom.`} />
        {!etat && <p role="status">Ouverture du modèle…</p>}
        {etat && 'erreur' in etat && <p role="alert">{etat.erreur}</p>}
      </div>
      <div className="plein-barre">
        {modeles.length > 1 && <label className="modele-choix"><span className="cache">Modèle</span><select value={i} onChange={(e) => setI(Number(e.target.value))}>{modeles.map((x, k) => <option key={x.url} value={k}>{x.nom}</option>)}</select></label>}
        <p>{etat && 'taille' in etat ? `${mm(etat.taille[0])} × ${mm(etat.taille[1])} × ${mm(etat.taille[2])} mm` : ''}</p>
        <button type="button" onClick={() => vue.current?.recentrer()} disabled={!etat || 'erreur' in etat}>Recentrer</button>
        <button type="button" onClick={fermer}>Fermer</button>
      </div>
    </dialog>
  );
}
