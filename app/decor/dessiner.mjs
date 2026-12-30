// Dessine les images de Babel : node decor/dessiner.mjs [dossier]
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { icone } from './icone.mjs';
import { SALLES } from './salles.mjs';
import { Toile } from './toile.mjs';
import { MOMENTS } from './scene.mjs';
import { DESSIN_A_PART, STYLES_DE_TOUR } from './chromas.mjs';
import { tour } from './tour.mjs';
import { spirale } from './spirale.mjs';
import * as hautes from './tours-hautes.mjs';
const d = process.argv[2] ?? fileURLToPath(new URL('../src/images', import.meta.url)); for (const x of ['salles', 'tours']) mkdirSync(`${d}/${x}`, { recursive: true });
// Une image par style et par heure ; les autres chromas ne changent que des couleurs de la palette, listées dans tours.json.
const palettes = {};
for (const [style, [, chromas]] of Object.entries(STYLES_DE_TOUR)) for (const [m, { teinte }] of Object.entries(MOMENTS)) {
  if (style === DESSIN_A_PART) { for (const c of Object.keys(chromas)) tour(c, m).png(`${d}/tours/${style}-${c}-${m}.png`, 1, teinte); continue; }
  const [, ...autres] = Object.entries(chromas).map(([c, [, echanges]]) => [c, echanges]);
  palettes[`${style}-${m}`] = { spirale, ...hautes }[style](m).png(`${d}/tours/${style}-${m}.png`, 1, teinte, Object.fromEntries(autres));
}
const styles = Object.fromEntries(Object.entries(STYLES_DE_TOUR).map(([style, [nom, chromas]]) => [style, { nom, ...(style === DESSIN_A_PART && { aPart: true }), chromas: Object.fromEntries(Object.entries(chromas).map(([c, [n]]) => [c, n])) }]));
writeFileSync(`${d}/tours/tours.json`, JSON.stringify({ styles, palettes }) + '\n');
icone().png(`${d}/icone.png`, 32); // icônes Windows ensuite : npx tauri icon src/images/icone.png
for (const [nom, dessine] of Object.entries(SALLES)) { const t = new Toile(128, 72); dessine(t); t.png(`${d}/salles/${nom}.png`, 8); }
