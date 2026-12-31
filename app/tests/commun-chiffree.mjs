// Partagé par les essais de l'archive chiffrée : le vrai GitHub, et la vraie fenêtre Windows avec ses données à part.
import { chromium } from '@playwright/test';
import { execFileSync, spawn } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const gh = (c, ...plus) => execFileSync('gh', ['api', c, ...plus], { encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'pipe'] });
export const brut = (c) => gh(c, '-H', 'Accept: application/vnd.github.raw+json');
export const compte = JSON.parse(gh('user')).login, CLAIR = `${compte}/babel-test`, SECRET = `${compte}/babel-test-archive`;
export const bilan = { rates: 0 };
export const dire = (ok, quoi, plus = '') => { if (!ok) bilan.rates++; console.log(`${ok ? 'ok  ' : 'RATÉ'} ${quoi}${plus ? ` : ${plus}` : ''}`); };
export const essai = async (quoi, f) => { try { dire(true, quoi, (await f()) ?? ''); } catch (e) { dire(false, quoi, String(e.message).split('\n').slice(0, 3).join(' ')); } };
export const attendre = (ms) => new Promise((r) => setTimeout(r, ms));

/** Un appareil : son dossier, sa fenêtre, ses clés à part. */
export class Appareil {
  constructor(exe, port) { this.exe = exe; this.port = port; this.donnees = mkdtempSync(join(tmpdir(), 'babel-essai-')); }
  async lancer(depot) {
    if (depot) writeFileSync(join(this.donnees, 'reglages.json'), JSON.stringify({ depot, origine: 'gh' }));
    const t = Date.now();
    this.app = spawn(this.exe, [], { env: { ...process.env, BABEL_DONNEES: this.donnees, WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: `--remote-debugging-port=${this.port}`, WEBVIEW2_USER_DATA_FOLDER: join(this.donnees, 'vue') } });
    this.nav = null;
    for (let i = 0; i < 100 && !this.nav; i++) { try { this.nav = await chromium.connectOverCDP(`http://127.0.0.1:${this.port}`); } catch { await attendre(100); } }
    if (!this.nav) throw new Error("la fenêtre n'a pas répondu");
    const p = this.p = this.nav.contexts()[0].pages()[0];
    p.setDefaultTimeout(30_000);
    p.on('pageerror', (e) => dire(false, 'erreur dans la page', e.message));
    await p.locator('main h1').waitFor();
    return Date.now() - t;
  }
  async aller(c) { await this.p.evaluate((x) => { location.hash = x; }, `#/${c}`); }
  moteur(nom, d = {}) { return this.p.evaluate(([n, x]) => window.__TAURI_INTERNALS__.invoke('moteur', { nom: n, donnees: x }).then((bon) => ({ bon }), (e) => ({ e })), [nom, d]).then((r) => { if (r.e) throw Object.assign(new Error(`${nom} : ${r.e.code} ${r.e.valeur ?? ''}`), r.e); return r.bon; }); }
  async fermer() { await this.nav?.close().catch(() => {}); this.nav = null; if (!this.app || this.app.exitCode !== null || this.app.signalCode) return; this.app.kill(); await new Promise((r) => this.app.once('exit', r)); await attendre(1200); }
  async finir() {
    // Les clés d'essai quittent le Gestionnaire d'identification.
    if (this.nav) await this.p.evaluate(() => window.__TAURI_INTERNALS__.invoke('deconnecter')).catch(() => {});
    await this.fermer(); rmSync(this.donnees, { recursive: true, force: true, maxRetries: 5, retryDelay: 400 });
  }
}
/** Le dépôt chiffré d'essai redevient vide. */
export function vider() {
  try { gh(`repos/${SECRET}`); } catch { return false; }
  if (!JSON.parse(gh(`repos/${SECRET}`)).private) throw new Error(`${SECRET} devrait être privé`);
  const arbre = JSON.parse(execFileSync('gh', ['api', `repos/${SECRET}/git/trees`, '--input', '-'], { input: JSON.stringify({ tree: [{ path: 'README.md', mode: '100644', type: 'blob', content: '# Essai\n' }] }), encoding: 'utf8' })).sha;
  const commit = JSON.parse(execFileSync('gh', ['api', `repos/${SECRET}/git/commits`, '--input', '-'], { input: JSON.stringify({ message: 'Essai', tree: arbre, parents: [] }), encoding: 'utf8' })).sha;
  gh(`repos/${SECRET}/git/refs/heads/main`, '-X', 'PATCH', '-f', `sha=${commit}`, '-F', 'force=true');
  for (const r of JSON.parse(gh(`repos/${SECRET}/releases`))) gh(`repos/${SECRET}/releases/${r.id}`, '-X', 'DELETE');
  return true;
}
/** Recopie la bibliothèque d'essai en clair vers une archive neuve, par les écrans de l'app. Rend les huit mots. */
export async function creerArchive(pc, photo) {
  const p = pc.p;
  await pc.aller('conversion'); await p.getByLabel('Nom du nouveau dépôt').fill('babel-test-archive'); await p.getByRole('button', { name: 'Créer ce dépôt privé' }).click();
  await p.getByRole('button', { name: 'Voir mes huit mots' }).click({ timeout: 60_000 });
  const mots = (await p.locator('.phrase li').allTextContents()).map((x) => x.trim()); if (photo) await p.screenshot({ path: photo });
  await p.getByRole('button', { name: 'Je les ai notés' }).click();
  for (const l of await p.locator('.trois label').all()) await l.locator('input').fill(mots[Number(/\d+/.exec(await l.textContent())[0]) - 1]);
  await p.getByRole('button', { name: 'Créer mon Babel' }).click();
  await p.getByRole('button', { name: 'Recopier les fiches' }).waitFor({ timeout: 60_000 });
  return mots;
}
