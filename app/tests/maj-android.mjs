// La mise à jour, pour de vrai, sur un téléphone : l'app d'essai passe de 0.5.0 à 0.5.1. node tests/maj-android.mjs <n° de série adb> <dossier de captures> [--sans-construire]
// L'app d'essai s'installe à côté de la vraie, puis se désinstalle. Demande JAVA_HOME et ANDROID_HOME, ou le SDK à sa place habituelle.
import { _android } from '@playwright/test';
import { execFileSync, execSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { FauxGithub } from '../src/coeur/faux-github.ts';

const [serie, captures] = process.argv.slice(2), PAQUET = 'io.github.josolf.babel.essai', JETON = randomUUID(), D = 'essai/babel';
const app = resolve(import.meta.dirname, '..'), racine = resolve(app, '../exemple'), atelier = join(tmpdir(), 'babel-maj-essai'), apk = (v) => join(atelier, `${v}.apk`);
mkdirSync(captures, { recursive: true }); mkdirSync(atelier, { recursive: true });
const adb = (...a) => execFileSync('adb', ['-s', serie, ...a], { maxBuffer: 1 << 28 }).toString(), sh = (c) => adb('shell', c), pause = (ms) => new Promise((r) => setTimeout(r, ms));

if (!process.argv.includes('--sans-construire')) {
  for (const v of ['0.5.0', '0.5.1']) {
    const o = { cwd: app, stdio: ['ignore', 'ignore', 'inherit'], env: { ...process.env, BABEL_VERSION: v } };
    execSync('npm run build', o); execSync(`${process.platform === 'win32' ? '.\\gradlew.bat' : './gradlew'} -q assembleEssai -PversionEssai=${v}`, { ...o, cwd: join(app, 'android') });
    copyFileSync(join(app, 'android/app/build/outputs/apk/essai/app-essai.apk'), apk(v));
  }
  // La même version, signée par quelqu'un d'autre : une clé jetable.
  const outils = join(process.env.ANDROID_HOME ?? join(process.env.LOCALAPPDATA ?? '', 'Android/Sdk'), 'build-tools'), jar = join(outils, readdirSync(outils).sort().at(-1), 'lib/apksigner.jar'), cle = join(atelier, 'autre.keystore');
  const java = (n) => join(process.env.JAVA_HOME, 'bin', n);
  if (!existsSync(cle)) execFileSync(java('keytool'), ['-genkeypair', '-keystore', cle, '-storepass', 'jetable', '-keypass', 'jetable', '-alias', 'autre', '-keyalg', 'RSA', '-dname', 'CN=autre'], { stdio: 'ignore' });
  execFileSync(java('java'), ['-jar', jar, 'sign', '--ks', cle, '--ks-pass', 'pass:jetable', '--out', apk('autre'), apk('0.5.1')]);
}
const bon = readFileSync(apk('0.5.1')), autre = readFileSync(apk('autre')), ancien = readFileSync(apk('0.5.0')), abime = Buffer.from(bon); abime[abime.length >> 1] ^= 1;
const sha = (o) => createHash('sha256').update(o).digest('hex'), URL_BASE = 'http://127.0.0.1:18099/maj/';
const CAS = {
  'coupée en route': { octets: bon.subarray(0, bon.length >> 1), taille: bon.length },
  'abîmée d’un seul bit': { octets: abime },
  'signée par une autre clé': { octets: autre, sha256: sha(autre), taille: autre.length },
  'ancienne, annoncée comme plus récente': { octets: ancien, sha256: sha(ancien), taille: ancien.length, version: '0.5.2' },
  'rangée ailleurs que chez Babel': { url: 'http://127.0.0.1:18100/Babel.apk' },
};
const depart = {};
for (const c of execFileSync('git', ['ls-files', '-z', '-co', '--exclude-standard'], { cwd: racine }).toString().split('\0').filter(Boolean)) depart[c] = new Uint8Array(readFileSync(join(racine, c)));
const faux = await FauxGithub.avec(depart, D); let cas = {}, jetonParti = false;
const serveur = createServer(async (q, r) => {
  const c = decodeURIComponent(q.url.slice(1)), json = (o, s = 200) => { r.writeHead(s, { 'content-type': 'application/json' }); r.end(JSON.stringify(o)); }; q.resume();
  if (c.startsWith('maj/')) {
    jetonParti ||= !!q.headers.authorization;
    if (c === 'maj/latest.json') return json({ version: cas.version ?? '0.5.1', notes: '- Une version **d’essai**', platforms: {}, android: { url: cas.url ?? `${URL_BASE}v0.5.1/Babel.apk`, sha256: cas.sha256 ?? sha(bon), taille: cas.taille ?? bon.length } });
    const o = cas.octets ?? bon; r.writeHead(200, { 'content-length': cas.taille ?? o.length }); return r.write(o, () => { if (o.length < (cas.taille ?? 0)) r.destroy(); else r.end(); });
  }
  if (q.headers.authorization !== `Bearer ${JETON}`) return json({ message: 'Bad credentials' }, 401);
  if (c === 'user') return json({ login: 'essai' }); if (c === `repos/${D}`) return json({ private: true });
  const m = /git\/blobs\/(\w{40})$/.exec(c); if (m) { const b = faux.blobs.get(m[1]); r.writeHead(b ? 200 : 404); return r.end(b); }
  if (c.startsWith(`repos/${D}/`)) { const x = await faux.api(q.method, c); return json(x.corps, x.statut); }
  json({ message: 'Not Found' }, 404);
});
await new Promise((r) => serveur.listen(18099, '127.0.0.1', r));

let rates = 0, appareil, p;
const dire = (ok, quoi, plus = '') => { if (!ok) rates++; console.log(`${ok ? 'ok  ' : 'RATÉ'} ${quoi}${plus ? ` : ${plus}` : ''}`); };
const photo = (nom) => writeFileSync(join(captures, `${nom}.png`), execFileSync('adb', ['-s', serie, 'exec-out', 'screencap', '-p'], { maxBuffer: 1 << 28 }));
const version = () => /versionName=(\S+)/.exec(sh(`dumpsys package ${PAQUET}`))?.[1];
async function lancer() {
  sh(`am start -W -n ${PAQUET}/io.github.josolf.babel.Principale`);
  p = await (await appareil.webView({ socketName: `webview_devtools_remote_${sh(`pidof ${PAQUET}`).trim()}` })).page(); p.setDefaultTimeout(20_000); await p.locator('main h1').waitFor();
}
/** Touche un bouton d'une fenêtre d'Android. Rend vrai s'il était là. */
const toucher = (motif) => { sh('uiautomator dump /sdcard/babel-ecran.xml'); const n = (sh('cat /sdcard/babel-ecran.xml').match(/<node [^>]*>/g) ?? []).find((x) => motif.test(x)), b = n && /bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/.exec(n); if (b) sh(`input tap ${(+b[1] + +b[3]) / 2} ${(+b[2] + +b[4]) / 2}`); return !!b; };
const attendreBouton = async (motif) => { for (let i = 0; i < 12; i++) { if (toucher(motif)) return true; await pause(700); } return false; };
const aller = (c) => p.evaluate((x) => { location.hash = x; }, `#/${c}`), majBouton = () => p.getByRole('button', { name: 'Mettre à jour' });

const avantEssai = / u0 (\S+\/\S+)/.exec(sh('dumpsys activity activities | grep -m1 topResumedActivity'))?.[1];
try {
  try { adb('uninstall', PAQUET); } catch { /* pas installée */ }
  adb('install', '-t', apk('0.5.0')); adb('reverse', 'tcp:18099', 'tcp:18099');
  appareil = (await _android.devices({ omitDriverInstall: true })).find((d) => d.serial() === serie);
  await lancer(); dire(version() === '0.5.0', 'version 0.5.0 installée');
  await p.getByLabel('Jeton').fill(JETON); await p.getByRole('button', { name: 'Se connecter' }).click(); await p.locator('.accueil-tete').waitFor();
  await p.locator('.point').first().waitFor({ state: 'attached' }); dire(true, 'version 0.5.1 signalée');
  for (const [nom, c] of Object.entries(CAS)) {
    cas = c; await aller('reglages'); await majBouton().click(); const a = p.getByRole('alert'); await a.waitFor();
    dire(version() === '0.5.0', `mise à jour ${nom} : refusée`, await a.innerText()); await aller(''); await p.locator('.carte').first().waitFor();
  }
  cas = {}; await p.evaluate(() => localStorage.setItem('babel.theme', 'clair'));
  await aller('nouveau'); await p.getByLabel('Nom', { exact: true }).fill('Brouillon à garder'); await aller('reglages'); await majBouton().scrollIntoViewIfNeeded(); await pause(500); photo('maj-tel');
  // Sans l'autorisation d'installer, l'app ouvre la bonne page d'Android et l'explique.
  await majBouton().click(); await p.getByRole('alert').waitFor(); await pause(1500); photo('maj-tel-autorisation');
  dire(!/essai\/io\.github/.test(sh('dumpsys activity activities | grep -m1 topResumedActivity')), "la page d'autorisation d'Android s'ouvre", await p.getByRole('alert').innerText());
  sh(`appops set ${PAQUET} REQUEST_INSTALL_PACKAGES allow`); sh('input keyevent BACK'); await pause(1200);
  try { await p.evaluate(() => 1); } catch { await lancer(); await aller('reglages'); } // Android peut fermer l'app en changeant ce droit.
  await majBouton().click(); await pause(2500); photo('maj-tel-confirmation');
  dire(await attendreBouton(/text="Annuler"/), "Android demande de confirmer"); await p.getByText("Mise à jour abandonnée").waitFor(); dire(version() === '0.5.0', 'annuler ne change rien');
  const pid = sh(`pidof ${PAQUET}`).trim(); await majBouton().click(); await pause(1500); dire(await attendreBouton(/text="(Mettre à jour|Installer)"/), 'mise à jour confirmée');
  // Google Play Protect peut encore demander son avis au propriétaire du téléphone. L'essai ne force jamais ce contrôle : il refuse, puis remplace l'app par adb.
  let garde = '';
  for (let i = 0; i < 40 && version() !== '0.5.1' && !garde; i++) {
    await pause(1000); sh('input keyevent WAKEUP');
    if (!/protectdialogs/.test(sh('dumpsys window | grep mCurrentFocus || true'))) continue;
    sh('uiautomator dump /sdcard/babel-ecran.xml'); garde = [...sh('cat /sdcard/babel-ecran.xml').matchAll(/ text="([^"]+)"/g)].map((m) => m[1]).join(' / ');
  }
  if (garde) {
    console.log(`     Play Protect : ${garde}`); if (!toucher(/text="(Ne pas installer|Annuler|OK)[^"]*"/i)) sh('input keyevent BACK');
    const a = p.getByRole('alert'); await a.waitFor({ timeout: 90_000 }); dire(version() === '0.5.0', 'refus de Play Protect : expliqué, rien de cassé', await a.innerText()); photo('maj-tel-refus'); adb('install', '-r', '-t', apk('0.5.1'));
  } else { await pause(2500); dire(!sh(`pidof ${PAQUET} || true`).includes(pid), "l'ancienne version est fermée"); }
  dire(version() === '0.5.1', 'version 0.5.1 installée', garde ? 'par adb' : "par l'app"); await lancer();
  await p.locator('.carte').first().waitFor(); dire(true, 'connexion gardée'); dire(await p.evaluate(() => localStorage.getItem('babel.theme')) === 'clair', 'réglages gardés');
  await aller('reglages'); await p.getByText('Brouillon à garder').waitFor(); dire(true, 'brouillon gardé'); dire(await p.getByText('Babel 0.5.1.').isVisible() && !(await majBouton().count()), 'plus rien à mettre à jour');
  dire(!jetonParti, 'le jeton GitHub ne part jamais vers la mise à jour');
} catch (e) { dire(false, 'essai interrompu', String(e.message).split('\n').slice(0, 3).join(' ')); photo('maj-tel-rate'); } finally {
  await appareil?.close().catch(() => {});
  for (const a of [['uninstall', PAQUET], ['reverse', '--remove', 'tcp:18099'], ['shell', 'rm -f /sdcard/babel-ecran.xml']]) try { adb(...a); } catch { /* déjà fait */ }
  if (avantEssai) sh(`am start -n ${avantEssai}`);
  serveur.close(); serveur.closeAllConnections();
}
console.log(rates ? `\n${rates} point(s) à corriger.` : '\nTout est bon.'); process.exitCode = rates ? 1 : 0;
