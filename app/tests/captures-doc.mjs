// Refait les captures de la documentation avec la bibliothèque d'exemple : node tests/captures-doc.mjs (l'interface doit tourner : npm run dev).
// Le montage du téléphone se fait dans la page : aucun outil d'image à installer.
import { chromium } from '@playwright/test';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

const sortie = join(import.meta.dirname, '../../docs/images'), base = 'http://localhost:1430/', nav = await chromium.launch({ channel: 'msedge' });
const prendre = async (l, h, echelle, adresse) => {
  const c = await nav.newContext({ viewport: { width: l, height: h }, deviceScaleFactor: echelle, colorScheme: 'dark', locale: 'fr-FR' });
  await c.addInitScript(() => localStorage.setItem('babel.heure', 'nuit'));
  const p = await c.newPage(); await p.goto(base + adresse); await p.locator('main h1').first().waitFor(); await p.waitForTimeout(1200); const o = await p.screenshot(); await c.close(); return o.toString('base64');
};
/** Pose des images côte à côte et rend un WebP. */
async function monter(images, l, h, espace, fichier) {
  const p = await nav.newPage();
  const b = await p.evaluate(async ([images, l, h, espace]) => {
    const c = document.createElement('canvas'); c.width = images.length * l + (images.length - 1) * espace; c.height = h; const x = c.getContext('2d');
    for (const [i, s] of images.entries()) { const m = new Image(); m.src = `data:image/png;base64,${s}`; await m.decode(); x.drawImage(m, i * (l + espace), 0); }
    return c.toDataURL('image/webp', 0.88).split(',')[1];
  }, [images, l, h, espace]);
  writeFileSync(join(sortie, `${fichier}.webp`), Buffer.from(b, 'base64')); await p.close();
}
for (const [f, a] of [['accueil', '#/'], ['connexion', '?scenario=vide#/'], ['fiche', '#/fiche/support-telephone'], ['parcours', '#/parcours/pc-neuf']]) await monter([await prendre(1280, 800, 1, a)], 1280, 800, 0, f);
await monter([await prendre(384, 780, 1.5, '?telephone#/'), await prendre(384, 780, 1.5, '?telephone#/fiche/detartrer-cafetiere'), await prendre(384, 780, 1.5, '?telephone#/modifier/detartrer-cafetiere')], 576, 1170, 48, 'telephone');
await nav.close();
