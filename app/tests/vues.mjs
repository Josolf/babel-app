// Captures de contrôle : node tests/vues.mjs <dossier>
import { chromium } from '@playwright/test';
const d = process.argv[2], b = await chromium.launch({ channel: 'msedge' });
const vues = { accueil: '', recherche: '#/recherche?q=support', fiche: '#/fiche/support-routeur', github: '#/fiche/veilleuse', parcours: '#/parcours/pc-neuf', nouveau: '#/nouveau', modifier: '#/modifier/7-zip', reglages: '#/reglages' };
for (const [theme, w, h] of [['dark', 1280, 820], ['light', 1280, 820], ['dark', 420, 800]]) {
  const p = await b.newPage({ viewport: { width: w, height: h }, colorScheme: theme });
  p.on('console', (m) => { if (m.type() === 'error') console.log(theme, m.text()); }); p.on('pageerror', (e) => console.log('!!', e.message));
  for (const [n, u] of Object.entries(vues)) {
    await p.goto(`http://localhost:1430/${u}`); await p.reload(); await p.waitForTimeout(700);
    const large = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    if (large > 0) console.log(`débordement ${n} ${w} : ${large}px`);
    await p.screenshot({ path: `${d}/${n}-${theme}-${w}.png`, fullPage: w < 500 });
  }
}
const p = await b.newPage({ viewport: { width: 1280, height: 820 }, colorScheme: 'dark' });
for (const s of ['vide', 'nouveau', 'horsligne', 'jeton']) { await p.goto(`http://localhost:1430/?scenario=${s}`); await p.waitForTimeout(700); await p.screenshot({ path: `${d}/scenario-${s}.png` }); }
await b.close();
