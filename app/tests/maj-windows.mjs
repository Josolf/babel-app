// La mise à jour, pour de vrai : une app d'essai, à côté de la vraie, passe seule de 0.5.0 à 0.5.1. node tests/maj-windows.mjs <dossier de captures> [--sans-construire]
// Elle a son nom, son dossier et sa propre clé de signature, jetable. Se sert de la session GitHub CLI, en lecture seule. Tout est désinstallé à la fin.
import { chromium } from '@playwright/test';
import { execFileSync, execSync, spawn } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const app = resolve(import.meta.dirname, '..'), captures = resolve(process.argv[2]), atelier = join(tmpdir(), 'babel-maj-essai');
const NOM = 'Babel essai', ID = 'io.github.josolf.babel.essai', PORT = 18101, VERSIONS = ['0.5.0', '0.5.1'];
const installe = join(process.env.LOCALAPPDATA, NOM), exe = join(installe, 'babel-essai.exe'), donnees = join(process.env.APPDATA, ID), vue = join(process.env.LOCALAPPDATA, ID);
mkdirSync(captures, { recursive: true }); mkdirSync(atelier, { recursive: true });
const attendre = (ms) => new Promise((r) => setTimeout(r, ms));
const ps = (c) => execFileSync('powershell', ['-NoProfile', '-NonInteractive', '-Command', c], { encoding: 'utf8' }).trim();
const cles = ['bonne', 'autre'].map((n) => join(atelier, `${n}.key`)), paquet = (v) => join(atelier, `${v}.exe`);

if (!process.argv.includes('--sans-construire')) {
  for (const c of cles) execSync(`npx tauri signer generate -w "${c}" -p "" --ci --force`, { cwd: app, stdio: 'ignore' });
  for (const version of VERSIONS) {
    const conf = join(atelier, `${version}.json`);
    writeFileSync(conf, JSON.stringify({ productName: NOM, mainBinaryName: 'babel-essai', identifier: ID, version, bundle: { createUpdaterArtifacts: true },
      plugins: { updater: { endpoints: [`http://127.0.0.1:${PORT}/latest.json`], pubkey: readFileSync(`${cles[0]}.pub`, 'utf8').trim(), dangerousInsecureTransportProtocol: true } } }));
    execSync(`npx tauri build --config "${conf}"`, { cwd: app, stdio: 'inherit', env: { ...process.env, BABEL_VERSION: version, TAURI_SIGNING_PRIVATE_KEY: cles[0], TAURI_SIGNING_PRIVATE_KEY_PASSWORD: '' } });
    const fait = join(app, `src-tauri/target/release/bundle/nsis/${NOM}_${version}_x64-setup.exe`);
    copyFileSync(fait, paquet(version)); copyFileSync(`${fait}.sig`, `${paquet(version)}.sig`);
  }
}
const signer = (fichier, cle, version) => { execSync(`npx tauri signer sign -f "${cle}" -p "" --app-version ${version} "${fichier}"`, { cwd: app, stdio: 'ignore' }); return readFileSync(`${fichier}.sig`, 'utf8').trim(); };
const bon = readFileSync(paquet('0.5.1')), signature = readFileSync(`${paquet('0.5.1')}.sig`, 'utf8').trim();
const copie = join(atelier, 'autre.exe'); copyFileSync(paquet('0.5.1'), copie);
const abime = Buffer.from(bon); abime[abime.length >> 1] ^= 1;
const CAS = {
  'coupée en route': { octets: bon.subarray(0, bon.length >> 1), annonce: bon.length },
  'abîmée d’un seul bit': { octets: abime },
  'signée par une autre clé': { octets: bon, signature: signer(copie, cles[1], '0.5.1') },
  'ancienne, annoncée comme plus récente': { octets: readFileSync(paquet('0.5.0')), signature: readFileSync(`${paquet('0.5.0')}.sig`, 'utf8').trim(), version: '0.5.2' },
};
let cas = {}, demandes = [];
const serveur = createServer((q, r) => {
  demandes.push({ url: q.url, jeton: !!q.headers.authorization });
  if (q.url === '/latest.json') { r.writeHead(200, { 'content-type': 'application/json' }); return r.end(JSON.stringify({ version: cas.version ?? '0.5.1', notes: '- Une version **d’essai**', platforms: { 'windows-x86_64': { url: `http://127.0.0.1:${PORT}/Babel-Setup.exe`, signature: cas.signature ?? signature } } })); }
  const o = cas.octets ?? bon; r.writeHead(200, { 'content-length': cas.annonce ?? o.length }); r.write(o, () => { if (cas.annonce) r.destroy(); else r.end(); });
});
await new Promise((r) => serveur.listen(PORT, '127.0.0.1', r));

let rates = 0, nav;
const dire = (ok, quoi, plus = '') => { if (!ok) rates++; console.log(`${ok ? 'ok  ' : 'RATÉ'} ${quoi}${plus ? ` : ${plus}` : ''}`); };
const pids = () => ps(`Get-CimInstance Win32_Process -Filter "Name='babel-essai.exe'" | ForEach-Object ProcessId`).split(/\s+/).filter(Boolean).map(Number);
const versionInstallee = () => ps(`(Get-Item '${exe}').VersionInfo.ProductVersion`);
async function brancher(essais = 100) { for (let i = 0; i < essais; i++) { try { nav = await chromium.connectOverCDP('http://127.0.0.1:9335'); const p = nav.contexts()[0].pages()[0]; p.setDefaultTimeout(20_000); await p.locator('main h1').waitFor(); return p; } catch { await attendre(200); } } throw new Error("la fenêtre n'a pas répondu"); }

try {
  execFileSync(paquet('0.5.0'), ['/S']); dire(versionInstallee() === '0.5.0', 'version 0.5.0 installée');
  mkdirSync(donnees, { recursive: true });
  const depot = `${JSON.parse(execFileSync('gh', ['api', 'user'], { encoding: 'utf8' })).login}/babel`;
  writeFileSync(join(donnees, 'reglages.json'), JSON.stringify({ depot, origine: 'gh' }));
  spawn(exe, [], { detached: true, stdio: 'ignore', env: { ...process.env, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: '--remote-debugging-port=9335' } }).unref();
  let p = await brancher();
  const point = p.locator('.barre .point'); await point.waitFor(); dire(true, 'version 0.5.1 signalée au démarrage');
  await p.evaluate(() => { localStorage.setItem('babel.theme', 'clair'); location.hash = '#/nouveau'; });
  for (const [nom, c] of Object.entries(CAS)) {
    cas = c; await p.evaluate(() => { location.hash = '#/reglages'; });
    await p.getByRole('button', { name: 'Mettre à jour' }).click(); const alerte = p.getByRole('alert'); await alerte.waitFor();
    dire(pids().length === 1 && versionInstallee() === '0.5.0', `mise à jour ${nom} : refusée`, await alerte.innerText());
    await p.evaluate(() => { location.hash = '#/'; }); await p.locator('.carte').first().waitFor();
  }
  cas = {};
  await p.evaluate(() => { location.hash = '#/nouveau'; }); await p.getByLabel('Nom', { exact: true }).fill('Brouillon à garder');
  await p.evaluate(() => { location.hash = '#/reglages'; }); await p.getByRole('button', { name: 'Mettre à jour' }).waitFor(); await p.screenshot({ path: join(captures, 'maj-windows.png') });
  const ancien = pids()[0]; await p.getByRole('button', { name: 'Mettre à jour' }).click(); await nav.close().catch(() => {});
  for (let i = 0; i < 300 && (pids().includes(ancien) || !pids().length); i++) await attendre(300);
  dire(!pids().includes(ancien) && pids().length === 1, "l'app s'est fermée, puis rouverte toute seule"); dire(versionInstallee() === '0.5.1', 'version 0.5.1 installée', versionInstallee());
  p = await brancher();
  await p.locator('.carte').first().waitFor(); dire(true, 'connexion gardée');
  dire(await p.evaluate(() => localStorage.getItem('babel.theme')) === 'clair', 'réglages gardés');
  await p.evaluate(() => { location.hash = '#/reglages'; }); await p.getByText('Brouillon à garder').waitFor(); dire(true, 'brouillon gardé');
  dire(await p.getByText('Babel 0.5.1.').isVisible() && await p.locator('.barre .point').count() === 0, 'plus rien à mettre à jour');
  dire(!demandes.some((d) => d.jeton), 'le jeton GitHub ne part jamais vers la mise à jour', `${demandes.length} demandes`);
} catch (e) { dire(false, 'essai interrompu', String(e.message).split('\n')[0]); } finally {
  await nav?.close().catch(() => {}); serveur.close(); serveur.closeAllConnections();
  for (const x of pids()) try { process.kill(x); } catch { /* déjà fermé */ } await attendre(1500);
  if (existsSync(join(installe, 'uninstall.exe'))) { execFileSync(join(installe, 'uninstall.exe'), ['/S']); await attendre(4000); }
  for (const d of [donnees, vue, installe]) rmSync(d, { recursive: true, force: true, maxRetries: 8, retryDelay: 500 });
}
console.log(rates ? `\n${rates} point(s) raté(s).` : '\nTout est bon.'); process.exitCode = rates ? 1 : 0;
