import { t } from '../../../noyau/textes.ts';
import { useCallback, useEffect, useRef, useState } from 'react';

export interface Vue { cle: string; url: string; legende: string }

export function Galerie({ vues, ouverte, ouvrir }: { vues: Vue[]; ouverte: number | null; ouvrir: (i: number | null) => void }) {
  const [i, setI] = useState(0);
  const bande = useRef<HTMLDivElement>(null);
  const actuel = Math.min(i, vues.length - 1);
  const changer = useCallback((n: number) => setI((n + vues.length) % vues.length), [vues.length]);
  useEffect(() => { if (ouverte !== null) setI(ouverte); }, [ouverte]);
  useEffect(() => {
    const v = bande.current?.children[actuel] as HTMLElement | undefined, b = bande.current;
    if (v && b) b.scrollTo({ left: v.offsetLeft - b.clientWidth / 2 + v.clientWidth / 2, behavior: 'smooth' });
  }, [actuel]);
  if (!vues.length) return null;
  const v = vues[actuel]!;
  return (
    <section className="galerie" aria-label={t.galerie.captures} onKeyDown={(e) => { if (ouverte === null && vues.length > 1 && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { e.preventDefault(); changer(actuel + (e.key === 'ArrowLeft' ? -1 : 1)); } }}>
      <button type="button" className="grande" onClick={() => ouvrir(actuel)} aria-label={t.guide.agrandir(v.legende || t.galerie.uneCapture)}><img src={v.url} alt={v.legende} /></button>
      <p className="legende">{v.legende}</p>
      {vues.length > 1 && (
        <div className="bande-cadre">
          <button type="button" className="fleche" aria-label={t.galerie.capturePrecedente} onClick={() => changer(actuel - 1)}>‹</button>
          <div className="bande" ref={bande}>
            {vues.map((x, k) => <button type="button" key={x.cle} aria-current={k === actuel} aria-label={x.legende || t.galerie.capture(k + 1)} onClick={() => setI(k)}><img src={x.url} alt="" loading="lazy" /></button>)}
          </div>
          <button type="button" className="fleche" aria-label={t.galerie.captureSuivante} onClick={() => changer(actuel + 1)}>›</button>
        </div>
      )}
      {ouverte !== null && <Plein vues={vues} depart={ouverte} fermer={() => ouvrir(null)} change={setI} />}
    </section>
  );
}

function Plein({ vues, depart, fermer, change }: { vues: Vue[]; depart: number; fermer: () => void; change: (i: number) => void }) {
  const d = useRef<HTMLDialogElement>(null);
  const [i, setI] = useState(depart);
  const [reel, setReel] = useState(false);
  const aller = (n: number) => { const k = (n + vues.length) % vues.length; setI(k); change(k); setReel(false); };
  useEffect(() => { d.current?.showModal(); }, []);
  const v = vues[i]!;
  return (
    <dialog ref={d} className="plein" aria-label={t.galerie.capturePleinEcran} onClose={fermer} onClick={(e) => { if (e.target === e.currentTarget) fermer(); }}
      onKeyDown={(e) => { if (e.key === 'ArrowLeft') aller(i - 1); if (e.key === 'ArrowRight') aller(i + 1); }}>
      <div className={reel ? 'plein-image reel' : 'plein-image'} onClick={(e) => { if (e.target === e.currentTarget) fermer(); }}>
        <img src={v.url} alt={v.legende} onClick={() => setReel(!reel)} />
      </div>
      <div className="plein-barre">
        {vues.length > 1 && <button type="button" onClick={() => aller(i - 1)}>{t.galerie.precedente}</button>}
        <p>{t.galerie.legende(v.legende, i + 1, vues.length)}</p>
        {vues.length > 1 && <button type="button" onClick={() => aller(i + 1)}>{t.galerie.suivante}</button>}
        <button type="button" autoFocus onClick={fermer}>{t.galerie.fermer}</button>
      </div>
    </dialog>
  );
}
