// G2 : une app plus ancienne ouverte sur l'archive chiffrée demande la mise à jour et n'écrit rien. node tests/ancienne.mjs <babel.exe d'une version 0.5> <dossier de captures>
// Se sert de babel-test-archive, laissé par vraie-chiffree.mjs ou mesures.mjs. L'exe s'extrait de Babel-Setup.exe avec 7-Zip.
import { join } from 'node:path';
import { Appareil, attendre, bilan, essai, gh, SECRET } from './commun-chiffree.mjs';

const [exe, captures] = process.argv.slice(2), pc = new Appareil(exe, 9338), tete = () => JSON.parse(gh(`repos/${SECRET}/git/ref/heads/main`)).object.sha;
const avant = tete();
try {
  await essai('G2 : elle s’ouvre et demande la mise à jour', async () => {
    await pc.lancer(SECRET); await attendre(4000); await pc.p.screenshot({ path: join(captures, 'ancienne.png') });
    const vu = (await pc.p.locator('body').innerText()).replace(/\s+/g, ' '); if (!/mettre l'app à jour/i.test(vu)) throw new Error(vu.slice(0, 300)); return vu.slice(0, 220);
  });
  await essai('G2 : aucune page n’écrit, même en insistant', async () => {
    for (const c of ['nouveau', 'reglages', 'recherche?q=a', '']) { await pc.aller(c); await attendre(700); }
    for (const b of await pc.p.locator('main button').all()) if (/réessayer/i.test(await b.innerText())) { await b.click(); await attendre(2000); }
    if (tete() !== avant) throw new Error('le dépôt a changé');
  });
} finally { await pc.finir(); }
console.log(bilan.rates ? `\n${bilan.rates} point(s) à corriger.` : '\nTout est bon.'); process.exitCode = bilan.rates ? 1 : 0;
