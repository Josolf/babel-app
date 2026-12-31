import { useEffect, useRef, useState } from 'react';
import type { Vue } from '../../../noyau/types.ts';
import { cleDeVue } from '../../../noyau/parcours.ts';
import { Carte } from './Carte.tsx';

/** Divisible par 1, 2, 3, 4, 5 et 6 colonnes : un bloc finit toujours sur une rangée pleine. */
const BLOC = 60;

/** Une longue liste ne garde à l'écran que ce qui s'y voit : les autres blocs laissent un vide de la même hauteur. */
export function Cartes({ l, categorie = false }: { l: Vue[]; categorie?: boolean }) {
  return <>{Array.from({ length: Math.ceil(l.length / BLOC) }, (_, i) => <Bloc key={i} l={l.slice(i * BLOC, (i + 1) * BLOC)} categorie={categorie} premier={!i} />)}</>;
}

function Bloc({ l, categorie, premier }: { l: Vue[]; categorie: boolean; premier: boolean }) {
  const u = useRef<HTMLUListElement>(null), [vu, setVu] = useState(premier), hauteur = useRef(0);
  useEffect(() => {
    const o = new IntersectionObserver(([e]) => {
      if (!e!.isIntersecting && e!.boundingClientRect.height) hauteur.current = e!.boundingClientRect.height;
      setVu(e!.isIntersecting);
    }, { rootMargin: '900px 0px' });
    o.observe(u.current!);
    return () => o.disconnect();
  }, []);
  // Avant d'avoir été vu, un bloc est estimé d'après la largeur de la page.
  const estimee = () => { const large = Math.min(innerWidth, 1560) - 56, colonnes = Math.max(1, Math.floor((large + 20) / (innerWidth <= 640 ? 177 : 270))); return Math.ceil(l.length / colonnes) * 320; };
  return <ul ref={u} className="cartes" style={vu ? undefined : { minHeight: hauteur.current || estimee() }}>{vu && l.map((e) => <Carte key={cleDeVue(e)} e={e} categorie={categorie} />)}</ul>;
}
