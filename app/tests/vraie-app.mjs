// Essai de la vraie fenêtre, avec le vrai GitHub : node tests/vraie-app.mjs <babel.exe> <dossier de captures>
// Se sert de la session GitHub CLI. Lit la bibliothèque du compte connecté, « <compte>/babel », et n'écrit que dans « <compte>/babel-test ».
// Les fiches d'essai sont prises dans son catalogue : rien n'est propre à une personne ici.
import { chromium } from '@playwright/test';
import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';

const [exe, captures] = process.argv.slice(2);
const gh = (c, brut) => execFileSync('gh', ['api', c, ...(brut ? ['-H', 'Accept: application/vnd.github.raw+json'] : [])], { encoding: 'utf8', maxBuffer: 1 << 28 });
const DEPOT = `${JSON.parse(gh('user')).login}/babel`, catalogue = JSON.parse(gh(`repos/${DEPOT}/contents/catalogue.json`, true));
const fiche = (f) => catalogue.entrees.find((e) => e.etat !== 'archive' && f(e));
const prive = (e) => JSON.parse(gh(`repos/${e.source.depot}`)).private;
mkdirSync(captures, { recursive: true });
const donnees = mkdtempSync(join(tmpdir(), 'babel-essai-')), recus = [];
let app, nav, rates = 0;
const dire = (ok, quoi, plus = '') => { if (!ok) rates++; console.log(`${ok ? 'ok  ' : 'RATÉ'} ${quoi}${plus ? ` : ${plus}` : ''}`); };
const essai = async (quoi, f) => { try { dire(true, quoi, (await f()) ?? ''); } catch (e) { dire(false, quoi, String(e.message).split('\n')[0]); } };

async function lancer(depot) {
  writeFileSync(join(donnees, 'reglages.json'), JSON.stringify({ depot, origine: 'gh' }));
  const t = Date.now();
  app = spawn(exe, [], { env: { ...process.env, BABEL_DONNEES: donnees, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: '--remote-debugging-port=9333', WEBVIEW2_USER_DATA_FOLDER: join(donnees, 'vue') } });
  for (let i = 0; i < 80; i++) { try { nav = await chromium.connectOverCDP('http://127.0.0.1:9333'); break; } catch { await new Promise((r) => setTimeout(r, 100)); } }
  if (!nav) throw new Error("la fenêtre n'a pas répondu");
  const p = nav.contexts()[0].pages()[0];
  p.setDefaultTimeout(20_000);
  p.on('pageerror', (e) => dire(false, 'erreur dans la page', e.message));
  await p.locator('main h1').waitFor();
  return { p, ms: Date.now() - t };
}
async function fermer() { await nav?.close().catch(() => {}); nav = null; app.kill(); await new Promise((r) => { if (app.exitCode !== null || app.signalCode) r(); else app.once('exit', r); }); await new Promise((r) => setTimeout(r, 1200)); }
const aller = async (p, c) => { await p.evaluate((x) => { location.hash = x; }, `#/${c}`); };
const recu = async (p, bouton, motif) => {
  const attente = p.locator('.avis', { hasText: motif }).last(); await bouton.click(); await attente.waitFor({ timeout: 60_000 });
};
const telechargement = (nom) => join(homedir(), 'Downloads', nom);

try {
  // --- Lecture, sur la vraie archive
  let { p, ms } = await lancer(DEPOT);
  dire(ms < 6000, 'premier démarrage, sans cache', `${ms} ms`);
  await p.screenshot({ path: join(captures, 'vraie-accueil.png') });
  await fermer();
  ({ p, ms } = await lancer(DEPOT));
  dire(ms < 2000, 'O4 : démarrage avec cache', `${ms} ms`);

  await essai('README privé affiché avec ses images', async () => {
    const f = fiche((e) => e.source.type === 'github' && e.source.depot !== `${DEPOT}-app` && prive(e)); if (!f) return 'aucune fiche de ce type';
    await aller(p, `fiche/${f.id}`); await p.locator('.readme h1, .readme h2').first().waitFor();
    await p.waitForFunction(() => [...document.querySelectorAll('.readme img')].some((i) => i.naturalWidth > 0));
    await p.screenshot({ path: join(captures, 'vraie-readme.png') });
  });
  await essai('README public affiché', async () => { const f = fiche((e) => e.source.type === 'winget' && e.source.depot); if (!f) return 'aucune fiche de ce type'; await aller(p, `fiche/${f.id}`); await p.locator('.readme h1, .readme h2').first().waitFor(); });
  await essai('images de l’archive', async () => { const f = fiche((e) => e.images.length > 1 && !e.source.depot); if (!f) return 'aucune fiche de ce type'; await aller(p, `fiche/${f.id}`); await p.waitForFunction(() => [...document.querySelectorAll('.guide img')].every((i) => i.naturalWidth > 0) && document.querySelector('.guide img')); });

  await essai('modèle 3D', async () => {
    const f = fiche((e) => e.fichiers.some((x) => /\.(stl|3mf)$/i.test(x.nom))); if (!f) return 'aucune fiche de ce type'; await aller(p, `fiche/${f.id}`); await p.getByRole('button', { name: 'Voir en 3D' }).click();
    const t = p.locator('.plein-barre p', { hasText: 'mm' }); await t.waitFor(); await p.waitForTimeout(400); await p.screenshot({ path: join(captures, 'vraie-3d.png') });
    const taille = await t.innerText(); await p.keyboard.press('Escape'); return taille;
  });

  await essai('tour, chroma et heure du décor', async () => {
    await aller(p, 'reglages'); await p.getByRole('button', { name: 'Soir', exact: true }).click(); await p.getByRole('radio', { name: 'Le Grand Arbre' }).check({ force: true }); await p.getByRole('radio', { name: 'Automne' }).check({ force: true });
    await p.waitForFunction(() => document.querySelectorAll('.tours img').length === 19 && [...document.querySelectorAll('.tours img')].every((i) => i.naturalWidth === 768)); await p.screenshot({ path: join(captures, 'vraie-reglages.png') });
    await aller(p, ''); await p.waitForFunction(() => /blob:/.test(document.querySelector('.accueil-tete')?.style.backgroundImage)); await p.waitForTimeout(400); await p.screenshot({ path: join(captures, 'vraie-tour.png') });
  });

  const lourde = fiche((e) => e.source.type === 'fichiers' && e.source.fichiers?.length), gros = lourde?.source.fichiers[0];
  const page = fiche((e) => !e.source.depot && e.fichiers.length && e.images.length) ?? fiche((e) => !e.source.depot);
  for (const n of [gros?.nom, `${page.id}.pdf`, `${page.id}.zip`]) if (n &&  existsSync(telechargement(n))) throw new Error(`${n} existe déjà dans Téléchargements : le déplacer avant l'essai`);
  await essai('gros fichier d’une Release, empreinte exacte', async () => {
    if (!lourde) return 'aucune fiche de ce type'; await aller(p, `fiche/${lourde.id}`); recus.push(gros.nom);
    await recu(p, p.getByRole('button', { name: `Télécharger ${gros.nom}` }), 'est dans Téléchargements');
    const f = readFileSync(telechargement(gros.nom)), s = createHash('sha256').update(f).digest('hex');
    if (s !== gros.sha256) throw new Error('empreinte différente');
    return `${(f.length / 1e6).toFixed(1)} Mo`;
  });
  await essai('export en PDF', async () => {
    await aller(p, `fiche/${page.id}`); await p.locator('.guide h2').first().waitFor(); recus.push(`${page.id}.pdf`);
    await p.getByRole('button', { name: 'Partager', exact: true }).click(); await recu(p, p.getByRole('button', { name: 'Enregistrer en PDF' }), 'PDF enregistré');
    const f = readFileSync(telechargement(`${page.id}.pdf`)); if (f.subarray(0, 5).toString() !== '%PDF-') throw new Error('ce n’est pas un PDF');
    writeFileSync(join(captures, 'exemple.pdf'), f); return `${Math.round(f.length / 1000)} ko`;
  });
  await essai('export en ZIP', async () => {
    recus.push(`${page.id}.zip`);
    await p.getByRole('button', { name: 'Partager', exact: true }).click(); await recu(p, p.getByRole('button', { name: 'Enregistrer en ZIP' }), 'ZIP enregistré');
    writeFileSync(join(captures, 'exemple.zip'), readFileSync(telechargement(`${page.id}.zip`))); return `${Math.round(statSync(telechargement(`${page.id}.zip`)).size / 1000)} ko`;
  });
  await essai('logiciels installés reconnus', async () => { if (!catalogue.parcours.some((x) => x.id === 'pc-neuf')) return 'aucun parcours pc-neuf'; await aller(p, 'parcours/pc-neuf'); await p.locator('.etapes li li', { hasText: '7-Zip' }).getByText('Déjà installé').waitFor({ timeout: 60_000 }); });
  await fermer();

  // --- Écriture, sur le dépôt d'essai
  ({ p } = await lancer(`${DEPOT}-test`));
  const nom = `Essai ${Date.now().toString(36)}`, id = nom.toLowerCase().replace(' ', '-');
  await essai('créer une fiche', async () => {
    await aller(p, 'nouveau'); await p.getByText('Juste du texte').click();
    await p.getByLabel('Nom', { exact: true }).fill(nom); await p.getByLabel('Résumé en une phrase').fill('Une fiche jetable.');
    await p.locator('textarea').fill('## Étapes\n\nRien à faire.');
    await p.getByRole('button', { name: 'Publier la fiche' }).click(); await p.getByRole('heading', { level: 1, name: nom }).waitFor({ timeout: 40_000 });
  });
  await essai('la modifier', async () => {
    await aller(p, `modifier/${id}`); await p.getByLabel('Résumé en une phrase').fill('Une fiche modifiée.');
    await p.getByRole('button', { name: 'Publier les modifications' }).click(); await p.locator('.fiche-resume', { hasText: 'modifiée' }).waitFor({ timeout: 40_000 });
  });
  await essai('la supprimer', async () => {
    await aller(p, `fiche/${id}`); await p.getByText('Archiver ou supprimer').click(); await p.getByRole('button', { name: 'Supprimer définitivement…' }).click();
    await p.getByLabel(/recopier/).fill(nom); await p.getByRole('button', { name: 'Supprimer définitivement', exact: true }).click();
    await p.locator('.avis', { hasText: 'est supprimée' }).waitFor({ timeout: 40_000 });
  });
  await fermer();
} catch (e) { dire(false, 'essai interrompu', e.message); } finally {
  if (app && app.exitCode === null && !app.signalCode) await fermer().catch(() => {});
  for (const n of recus) rmSync(telechargement(n), { force: true });
  rmSync(donnees, { recursive: true, force: true, maxRetries: 5, retryDelay: 400 });
}
console.log(rates ? `\n${rates} point(s) à corriger.` : '\nTout est bon.');
process.exitCode = rates ? 1 : 0;
