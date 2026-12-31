// Ce que l'app consomme vraiment, comparé aux budgets : node tests/mesures.mjs <babel.exe> [résultat.json]
// Se sert de la session GitHub CLI et de la bibliothèque du compte connecté, en lecture seule. Ne pas toucher au PC pendant les cinq minutes de l’essai.
// Avec BABEL_ARCHIVE (un dossier fait par « cargo run --release --example mesure 10000 <dossier> » dans moteur) et BABEL_PHRASE, l'archive chiffrée de ce
// dossier remplace d'abord celle du dépôt d'essai babel-test-archive, et c'est elle qui est mesurée.
// Tout le réseau de l'app passe par un relais local qui compte les octets et note les sites contactés, sans rien pouvoir lire : tout est chiffré.
import { chromium } from '@playwright/test';
import { execFileSync, spawn } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { connect } from 'node:net';
import { cpus, tmpdir } from 'node:os';
import { join } from 'node:path';
import { chercher, preparer } from '../../noyau/recherche.ts';

const [exe, sortie] = process.argv.slice(2), ici = import.meta.dirname, REPOS = 120;
const gh = (c, brut) => execFileSync('gh', ['api', c, ...(brut ? ['-H', 'Accept: application/vnd.github.raw+json'] : [])], { encoding: 'utf8', maxBuffer: 1 << 28 });
const { BABEL_ARCHIVE: archive, BABEL_PHRASE: phrase } = process.env, login = JSON.parse(gh('user')).login, depot = archive ? `${login}/babel-test-archive` : `${login}/babel`;
let fiches;
if (archive) {
  const { vider } = await import('./commun-chiffree.mjs'); if (!vider()) throw new Error(`${depot} n'existe pas : lancer d'abord vraie-chiffree.mjs`);
  const copie = mkdtempSync(join(tmpdir(), 'babel-essai-')); cpSync(join(archive, 'lieu'), copie, { recursive: true });
  for (const a of [['init', '-q', '-b', 'main'], ['add', '-A'], ['-c', 'user.name=Babel', '-c', 'user.email=babel@example.com', 'commit', '-qm', 'Babel'], ['push', '-qf', `https://github.com/${depot}.git`, 'main']]) execFileSync('git', a, { cwd: copie, stdio: ['ignore', 'ignore', 'pipe'] });
  rmSync(copie, { recursive: true, force: true, maxRetries: 8, retryDelay: 500 });
} else fiches = JSON.parse(gh(`repos/${depot}/contents/catalogue.json`, true)).entrees.length;
/** Les seuls sites qu'une bibliothèque sur GitHub a besoin de joindre. */
const PERMIS = /^(api|uploads|objects|codeload|release-assets)?\.?(github\.com|githubusercontent\.com)$/;

const attendre = (ms) => new Promise((r) => setTimeout(r, ms));
let compte = new Map();
const relais = createServer((_, r) => { r.writeHead(403); r.end(); }).on('connect', (q, client, tete) => {
  const [hote, port] = q.url.split(':'), noter = (n) => compte.set(hote, (compte.get(hote) ?? 0) + n), loin = connect(Number(port), hote, () => {
    client.write('HTTP/1.1 200 OK\r\n\r\n'); loin.write(tete); client.pipe(loin); loin.pipe(client);
  });
  noter(0); loin.on('data', (d) => noter(d.length)); client.on('data', (d) => noter(d.length));
  for (const s of [client, loin]) s.on('error', () => { client.destroy(); loin.destroy(); });
});
await new Promise((r) => relais.listen(0, '127.0.0.1', r));
const porte = `http://127.0.0.1:${relais.address().port}`;

const ps = (c) => execFileSync('powershell', ['-NoProfile', '-NonInteractive', '-Command', c], { encoding: 'utf8', maxBuffer: 1 << 26 });
/** Babel et tous les processus de sa fenêtre : temps de calcul en secondes, mémoire propre en Mo. */
function releve(pid) {
  const l = JSON.parse(ps('Get-CimInstance Win32_Process | Select-Object ProcessId,ParentProcessId,KernelModeTime,UserModeTime | ConvertTo-Json -Compress'));
  const ids = new Set([pid]);
  for (let n = 0; n !== ids.size;) { n = ids.size; for (const p of l) if (ids.has(p.ParentProcessId)) ids.add(p.ProcessId); }
  const m = [JSON.parse(ps(`Get-CimInstance Win32_PerfRawData_PerfProc_Process | Where-Object { @(${[...ids]}) -contains $_.IDProcess } | Select-Object WorkingSetPrivate | ConvertTo-Json -Compress`))].flat();
  return { t: performance.now() / 1000, calcul: l.filter((p) => ids.has(p.ProcessId)).reduce((s, p) => s + (p.KernelModeTime + p.UserModeTime) / 1e7, 0), memoire: m.reduce((s, x) => s + Number(x.WorkingSetPrivate), 0) / 1e6 };
}
const fenetre = (pid, etat) => ps(`Add-Type -Name F -Namespace B -MemberDefinition '[DllImport("user32.dll")] public static extern bool ShowWindow(System.IntPtr h, int c);'; [B.F]::ShowWindow((Get-Process -Id ${pid}).MainWindowHandle, ${etat}) | Out-Null`);

const donnees = mkdtempSync(join(tmpdir(), 'babel-mesures-'));
let app, nav;
async function lancer() {
  // Un compte neuf ferait autre chose : la bibliothèque est déjà choisie, comme au quotidien.
  if (!existsSync(join(donnees, 'reglages.json'))) writeFileSync(join(donnees, 'reglages.json'), JSON.stringify({ depot, origine: 'gh' }));
  compte = new Map();
  const t = Date.now();
  app = spawn(exe, [], { env: { ...process.env, HTTPS_PROXY: porte, HTTP_PROXY: porte, BABEL_DONNEES: donnees, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=9334 --proxy-server=${porte}`, WEBVIEW2_USER_DATA_FOLDER: join(donnees, 'vue') } });
  for (let i = 0; !nav && i < 100; i++) nav = await chromium.connectOverCDP('http://127.0.0.1:9334').catch(() => attendre(50));
  await nav.contexts()[0].pages()[0].locator('.rayons, .carte, main h1').first().waitFor();
  return Date.now() - t;
}
const lacher = async () => { await nav?.close().catch(() => {}); nav = null; };
async function fermer() { await lacher(); if (app?.exitCode === null && !app.signalCode) { app.kill(); await new Promise((r) => app.once('exit', r)); } await attendre(1500); }
const reseau = () => [...compte.values()].reduce((s, n) => s + n, 0) / 1000;
async function repos() { const a = releve(app.pid); await attendre(REPOS * 1000); const b = releve(app.pid); return { cpu: ((b.calcul - a.calcul) / (b.t - a.t)) * 100, memoire: b.memoire }; }

const m = {}, sites = new Set();
const relever = () => { for (const h of compte.keys()) sites.add(h); };
try {
  m.premier = await lancer();
  const page = () => nav.contexts()[0].pages()[0];
  if (archive) {
    const p = page(); await p.getByRole('heading', { name: 'Ouvrir mon Babel' }).waitFor(); await attendre(1500); const avant = reseau(), t = Date.now();
    await p.evaluate((phrase) => window.__TAURI_INTERNALS__.invoke('moteur', { nom: 'ouvrir.phrase', donnees: { phrase, nom: 'Mesures' } }), phrase); await p.reload(); await p.locator('.rayons').first().waitFor().catch(async (e) => { await p.screenshot({ path: 'mesures-rate.png' }); throw new Error(`${e.message}\n${await p.locator('body').innerText()}`); });
    m.ouverture = Date.now() - t; await attendre(3000); m.reseauOuverture = reseau() - avant;
    await attendre(5000); // le cache et la recherche se préparent après l'affichage
    m.rechercheApp = await p.evaluate(async () => { let pire = 0; for (const q of ['maison', 'chat jardin', 'xqz', 'a']) { const t = performance.now(); location.hash = `#/recherche?q=${encodeURIComponent(q)}`; await new Promise((ok) => { const f = () => { const r = document.querySelector('main.resultats'); if (r && r.getAttribute('aria-busy') !== 'true' && document.querySelector('input[type=search]')?.value === q) ok(); else requestAnimationFrame(f); }; requestAnimationFrame(f); }); pire = Math.max(pire, performance.now() - t); } return pire; });
    fiches = (await p.evaluate(() => window.__TAURI_INTERNALS__.invoke('moteur', { nom: 'charger', donnees: { connu: '' } }))).fiches?.length;
  }
  await attendre(6000); m.reseauPremier = reseau(); relever(); await fermer();
  m.demarrage = await lancer(); await attendre(6000); m.reseau = reseau();
  await lacher(); await attendre(9000);
  const avant = reseau(), visible = await repos(); m.repos = visible.cpu; m.memoire = visible.memoire;
  fenetre(app.pid, 6); await attendre(4000);
  const cachee = await repos(); m.cachee = cachee.cpu; m.memoireCachee = cachee.memoire; m.reseauRepos = reseau() - avant; relever();
  fenetre(app.pid, 9);
  if (archive) { await fermer(); await lancer(); await nav.contexts()[0].pages()[0].evaluate(() => window.__TAURI_INTERNALS__.invoke('deconnecter')); } // la clé d'essai quitte Windows
} finally { await fermer(); relais.close(); rmSync(donnees, { recursive: true, force: true, maxRetries: 8, retryDelay: 500 }); }

const mots = 'imprimante serveur reseau image tableau script windows musique lampe clavier sauvegarde modele photo recette voyage jardin'.split(' ');
const mille = preparer(Array.from({ length: 10_000 }, (_, i) => ({ id: `fiche-${i}`, categorie: 'notes', titre: `${mots[i % 16]} ${mots[(i * 7 + 3) % 16]} ${i}`, resume: `Une page sur ${mots[(i * 5) % 16]} et ${mots[(i * 11) % 16]}, pour l'essai.`, etiquettes: [mots[(i * 3) % 16]], etat: 'actif', source: { type: 'aucune' } })));
const temps = ['sauvegarde', 'imprimnte', 'photo recette', 'x'].map((q) => { const t = performance.now(); chercher(mille, q); return performance.now() - t; });
m.recherche = Math.max(...temps);
const livre = (n) => { const f = join(ici, '../dist-livraison', n); return existsSync(f) ? statSync(f).size / 1e6 : undefined; };
m.installateur = livre('Babel-Setup.exe'); m.apk = livre('Babel.apk'); m.programme = statSync(exe).size / 1e6;

const BUDGETS = [
  ['repos', 'Processeur, fenêtre visible, sans rien faire', 0.2, "% d'un cœur"], ['cachee', 'Processeur, fenêtre réduite', 0.05, "% d'un cœur"],
  ['memoire', 'Mémoire', 260, 'Mo'], ['memoireCachee', 'Mémoire, fenêtre réduite', 260, 'Mo'], ['demarrage', 'Démarrage avec cache', 1000, 'ms'], ['premier', 'Premier démarrage, sans cache', 3000, 'ms'],
  ['ouverture', 'Première ouverture avec les huit mots, jusqu’aux rayons', 5000, 'ms'], ['reseauOuverture', 'Réseau de cette ouverture, tout compris', 500, 'Ko'], ['rechercheApp', 'Recherche dans l’app, jusqu’à l’affichage', 250, 'ms'],
  ['reseau', 'Réseau au démarrage', 400, 'Ko'], ['reseauPremier', 'Réseau au premier démarrage, images comprises', null, 'Ko'], ['reseauRepos', 'Réseau au repos, pendant quatre minutes', 0.5, 'Ko'],
  ['recherche', 'Recherche dans 10 000 fiches', 100, 'ms'], ['installateur', 'Installateur Windows', 10, 'Mo'], ['apk', 'APK Android', 8, 'Mo'], ['programme', 'Programme Windows', null, 'Mo'],
];
let rates = 0;
const nombre = (x) => x.toLocaleString('fr', { maximumFractionDigits: x < 10 ? 2 : 0 });
console.log(`Bibliothèque ${archive ? 'chiffrée ' : ''}de ${fiches} fiches, ${cpus().length} cœurs.\n`);
for (const [c, quoi, budget, unite] of BUDGETS) {
  if (m[c] === undefined) continue;
  const trop = budget !== null && m[c] > budget; if (trop) rates++;
  console.log(`${trop ? 'TROP' : 'ok  '} ${quoi} : ${nombre(m[c])} ${unite}${budget === null ? '' : ` (budget ${nombre(budget)})`}`);
}
const ailleurs = [...sites].filter((h) => !PERMIS.test(h));
console.log(`${ailleurs.length ? 'TROP' : 'ok  '} Sites contactés : ${[...sites].join(', ')}`); if (ailleurs.length) rates++;
if (sortie) writeFileSync(sortie, `${JSON.stringify({ ...Object.fromEntries(Object.entries(m).filter(([, v]) => v !== undefined).map(([k, v]) => [k, Math.round(v * 100) / 100])), sites: [...sites].sort() }, null, 1)}\n`);
console.log(rates ? `\n${rates} budget(s) dépassé(s).` : '\nTous les budgets sont tenus.');
process.exitCode = rates ? 1 : 0;
