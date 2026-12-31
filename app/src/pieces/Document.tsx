import { langue, t } from '../../../noyau/textes.ts';
import { depotDe } from '../../../noyau/types.ts';
import { renderToStaticMarkup } from 'react-dom/server';
import type { Entree } from '../../../noyau/types.ts';
import { cheminDans, type Readme } from '../coeur/distant.ts';
import { octets } from '../coeur/format.ts';
import { Guide } from './Guide.tsx';

export interface LienFichier { nom: string; taille?: number; url?: string }
interface Props {
  e: Entree; guide: string; readme: Readme | null; liens: LienFichier[];
  image: (nom: string) => string | null;
  imageReadme: (chemin: string) => string | null;
}

/** La fiche mise en page pour quelqu'un d'autre : sert au PDF et au ZIP. */
export function Document({ e, guide, readme, liens, image, imageReadme }: Props) {
  const s = e.source, c = e.images[0], couverture = c?.nom.startsWith('00-') ? image(c.nom) : null;
  const web = (h: string) => (/^https?:/.test(h) || h.startsWith('#') ? h : '');
  return (
    <article className="document">
      <header>
        <h1>{e.titre}</h1>
        <p className="resume">{e.resume}</p>
        {couverture && <img src={couverture} alt="" />}
      </header>
      {(liens.length > 0 || s.type !== 'aucune') && (
        <section className="obtenir">
          <h2>{t.document.obtenir}</h2>
          <ul>
            {liens.map((l) => <li key={l.nom}>{l.url ? <a href={l.url}>{l.nom}</a> : l.nom}{l.taille ? ` (${octets(l.taille)})` : ''}</li>)}
            {s.type === 'winget' && <li>{t.document.dansTerminalWindows}{' '}<code>{`winget install --id ${s.id} -e`}</code></li>}
            {s.type === 'winget' && s.lien && <li><a href={s.lien}>{s.lien}</a></li>}
            {s.type === 'lien' && <li><a href={s.url}>{s.url}</a></li>}
            {depotDe(s) && (s.type !== 'github' || !liens.length) && <li><a href={`https://github.com/${depotDe(s)}`}>https://github.com/{depotDe(s)}</a></li>}
          </ul>
        </section>
      )}
      {guide.trim() && <Guide texte={guide} image={(src) => image(src.replace(/^(\.\/)?images\//, ''))} adresse={web} prefixe="d-" />}
      {readme && <Guide texte={readme.texte} prefixe="r-" adresse={(h) => { const p = h.startsWith('#') ? null : cheminDans(readme, h); return p ? `https://github.com/${readme.depot}/blob/HEAD/${p}` : web(h); }}
        image={(src) => { const p = cheminDans(readme, src); return p ? imageReadme(p) : null; }} />}
      {e.licence && <footer>{t.document.licence(e.licence)}</footer>}
    </article>
  );
}

const STYLE = `:root{color-scheme:light}body{margin:0;background:#eeeef6;color:#1b1b33;font:17px/1.55 "Segoe UI",system-ui,sans-serif}
.document{max-width:760px;margin:0 auto;padding:40px 24px 64px;background:#fff}h1{font-size:2.2rem;line-height:1.1;margin:0 0 8px}h2{margin:1.8em 0 .5em;line-height:1.2}
.resume{font-size:1.15rem;color:#5a5a78;margin:0 0 20px}img{max-width:100%;height:auto;border-radius:4px}.obtenir{border-left:6px solid #4a3fae;padding:4px 20px;background:#f6f6fb}
a{color:#4a3fae}code{background:#eeeef6;padding:.1em .35em;border-radius:3px;overflow-wrap:anywhere}pre{background:#1b1b33;color:#f1eff8;padding:14px 16px;border-radius:4px;overflow:auto}pre code{background:none;padding:0;color:inherit}
table{border-collapse:collapse;width:100%}th,td{border-bottom:1px solid #d3d3e4;padding:7px 10px;text-align:left;vertical-align:top}.table{overflow-x:auto}footer{margin-top:40px;color:#5a5a78}.image-absente{color:#5a5a78}`;

export function pageHtml(p: Props): string {
  const titre = p.e.titre.replace(/[<>&"]/g, (c) => `&#${c.charCodeAt(0)};`);
  return `<!doctype html><html lang="${langue}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${titre}</title><style>${STYLE}</style></head><body>${renderToStaticMarkup(<Document {...p} />)}</body></html>`;
}
