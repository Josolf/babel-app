import { t } from '../../../noyau/textes.ts';
import { isValidElement, memo, type ReactNode } from 'react';
import Markdown from 'react-markdown';
import rehypeRaw from 'rehype-raw';
import rehypeSanitize from 'rehype-sanitize';
import remarkGfm from 'remark-gfm';
import { decoder } from '../../../noyau/fiche.ts';
import { ancre } from '../../../noyau/index.ts';

export interface GuideProps {
  texte: string;
  /** Adresse affichable d'une image du texte ; `null` si elle ne peut pas être montrée. */
  image: (src: string) => string | null;
  /** Clic sur un lien. Absent : lien ordinaire, pour un document exporté. */
  lien?: (href: string) => void;
  ouvrirImage?: (src: string) => void;
  adresse?: (href: string) => string;
  /** Distingue les ancres quand deux guides sont sur la même page. */
  prefixe?: string;
}

const texteDe = (n: ReactNode): string => (typeof n === 'string' || typeof n === 'number' ? String(n) : Array.isArray(n) ? n.map(texteDe).join('') : isValidElement<{ children?: ReactNode }>(n) ? texteDe(n.props.children) : '');

/** Affiche un guide. Le HTML des README est accepté mais nettoyé : ni script, ni style, ni gestionnaire d'événement. */
export const Guide = memo(function Guide({ texte, image, lien, ouvrirImage, adresse = (h) => h, prefixe = 'g-' }: GuideProps) {
  const titre = (N: 'h2' | 'h3' | 'h4') => ({ children }: { children?: ReactNode }) => <N id={prefixe + ancre(texteDe(children))}>{children}</N>;
  return (
    <div className="guide">
      <Markdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeRaw, rehypeSanitize]}
        components={{
          h1: titre('h2'), h2: titre('h2'), h3: titre('h3'), h4: titre('h4'),
          img: ({ src, alt, width }) => {
            const s = typeof src === 'string' ? src : '', url = s ? image(s) : null;
            if (!url) return alt ? <span className="image-absente">{alt}</span> : null;
            const i = <img src={url} alt={alt ?? ''} loading={lien ? 'lazy' : undefined} {...(width ? { width } : {})} />;
            return ouvrirImage ? <button type="button" className="image-guide" onClick={() => ouvrirImage(s)} aria-label={t.guide.agrandir(alt)}>{i}</button> : i;
          },
          a: ({ href, children }) => {
            const h = href ?? '';
            if (!lien) return <a href={adresse(h)}>{children}</a>;
            return <a href={h} onClick={(e) => { e.preventDefault(); if (h.startsWith('#')) document.getElementById(prefixe + decoder(h.slice(1)).replace(/^user-content-/, ''))?.scrollIntoView({ behavior: 'smooth' }); else lien(h); }} onAuxClick={(e) => e.preventDefault()}>{children}</a>;
          },
          pre: ({ children }) => {
            const code = isValidElement<{ className?: string; children?: ReactNode }>(children) ? children : null;
            const brut = texteDe(code?.props.children).replace(/\n$/, '');
            if (/language-mermaid/.test(code?.props.className ?? '')) return <p className="note">{t.guide.schemaVisibleGithub}</p>;
            return <div className="code"><pre>{children}</pre>{lien && <Copier texte={brut} />}</div>;
          },
          // Une source d'image viserait un autre site sans passer par « image ».
          source: () => null,
          table: ({ children }) => <div className="table"><table>{children}</table></div>,
          input: (p) => <input type="checkbox" checked={!!p.checked} readOnly tabIndex={-1} aria-hidden="true" />,
        }}>
        {texte}
      </Markdown>
    </div>
  );
});

export function Copier({ texte, nom = t.guide.copier }: { texte: string; nom?: string }) {
  return <button type="button" className="copier" onClick={(e) => { const b = e.currentTarget; void navigator.clipboard.writeText(texte).then(() => { b.textContent = t.guide.copie; setTimeout(() => { b.textContent = nom; }, 1500); }); }}>{nom}</button>;
}

/** Titres de second niveau, pour le sommaire. */
export function sommaire(texte: string): string[] {
  const net = texte.replace(/^(```|~~~)[\s\S]*?^\1/gm, '');
  return [...net.matchAll(/^##\s+(.+?)\s*#*\s*$/gm)].map((m) => m[1]!.replace(/[`*_]|\[([^\]]*)\]\([^)]*\)/g, '$1'));
}
