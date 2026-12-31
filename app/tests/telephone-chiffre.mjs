// L'archive chiffrée entre le PC et un téléphone, avec le vrai GitHub : node tests/telephone-chiffre.mjs <n° de série adb> <babel.exe> <dossier de captures>
// Avant : gradlew assembleEssai. Le téléphone parle au PC, qui transmet à GitHub : aucun vrai jeton n'arrive sur l'appareil d'essai.
// Même dépôts d'essai que vraie-chiffree.mjs. L'app d'essai s'installe à côté de la vraie, puis se désinstalle.
import { _android } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { Appareil, attendre, bilan, brut, CLAIR, creerArchive, dire, essai as essayer, SECRET, vider } from './commun-chiffree.mjs';

const [serie, exe, captures] = process.argv.slice(2), PAQUET = 'io.github.josolf.babel.essai', FAUX = randomUUID(), VRAI = execFileSync('gh', ['auth', 'token'], { encoding: 'utf8' }).trim();
mkdirSync(captures, { recursive: true });
const adb = (...a) => execFileSync('adb', ['-s', serie, ...a], { maxBuffer: 1 << 28 }).toString(), sh = (c) => adb('shell', c);
const photo = async (nom) => writeFileSync(join(captures, `${nom}.png`), execFileSync('adb', ['-s', serie, 'exec-out', 'screencap', '-p'], { maxBuffer: 1 << 28 }));
const essai = (quoi, f) => essayer(quoi, async () => { try { return await f(); } catch (e) { await photo(`rate-${bilan.rates + 1}`).catch(() => {}); throw e; } });

// --- Le relais : l'archive d'essai et rien d'autre
let demandes = 0, octets = 0;
const relais = createServer(async (q, r) => {
  try {
    const l = []; for await (const x of q) l.push(x);
    const c = q.url.slice(1), envoi = /^repos\/[^/]+\/[^/]+\/releases\/\d+\/assets\?name=/.test(c) && q.method === 'POST';
    if (q.headers.authorization !== `Bearer ${FAUX}`) { r.writeHead(401); return r.end('{}'); }
    if (c !== 'user' && c !== `repos/${SECRET}` && !c.startsWith(`repos/${SECRET}/`)) { r.writeHead(404); return r.end('{}'); }
    const h = { authorization: `Bearer ${VRAI}`, 'user-agent': 'babel-app' };
    for (const n of ['accept', 'if-none-match', 'range', 'content-type', 'x-github-api-version']) if (q.headers[n]) h[n] = q.headers[n];
    const x = await fetch(`https://${envoi ? 'uploads' : 'api'}.github.com/${c}`, { method: q.method, headers: h, redirect: 'manual', ...(l.length ? { body: Buffer.concat(l) } : {}) }), o = Buffer.from(await x.arrayBuffer());
    demandes++; octets += o.length;
    const e = { 'content-length': o.length }; for (const n of ['etag', 'location', 'content-type', 'content-range', 'retry-after', 'x-ratelimit-remaining', 'x-ratelimit-reset']) if (x.headers.get(n)) e[n] = x.headers.get(n);
    if (x.status === 204 || x.status === 304) delete e['content-length'];
    r.writeHead(x.status, e); r.end(x.status === 204 || x.status === 304 ? undefined : o);
  } catch { r.destroy(); }
});
await new Promise((ok) => relais.listen(18099, '127.0.0.1', ok));

let appareil, p;
async function lancer(attendu = 'main h1') {
  sh(`am force-stop ${PAQUET}`); const t = Date.now(); sh(`am start -W -n ${PAQUET}/io.github.josolf.babel.Principale`);
  const vue = await appareil.webView({ socketName: `webview_devtools_remote_${sh(`pidof ${PAQUET}`).trim()}` });
  p = await vue.page(); p.setDefaultTimeout(30_000); p.on('pageerror', (e) => dire(false, 'erreur dans la page', e.message));
  await p.locator(attendu).first().waitFor(); return Date.now() - t;
}
const aller = (c) => p.evaluate((x) => { location.hash = x; }, `#/${c}`), resume = () => sh('dumpsys activity activities | grep -m1 topResumedActivity');
const fermerClavier = async () => { if (await p.evaluate(() => { const a = document.activeElement, t = /INPUT|TEXTAREA/.test(a?.tagName ?? ''); if (t) a.blur(); return t; })) await attendre(600); };
const appuyer = async (l) => { await fermerClavier(); await l.click(); };
/** Le moteur du téléphone, comme l'interface l'appelle. */
const moteur = (nom, d = {}) => p.evaluate(([n, x]) => new Promise((ok) => {
  const id = 1e6 + Math.floor(Math.random() * 1e6), b = window.__babel, avant = b.rendre;
  b.rendre = (i, r) => { if (i !== id) return avant(i, r); b.rendre = avant; ok(r); }; window.Android.appeler(id, 'moteur', JSON.stringify({ nom: n, donnees: x }));
}), [nom, d]).then((r) => { if ('genre' in r) throw Object.assign(new Error(r.code), { code: r.code }); return r.bon; });
const ecrire = async (page, va, toucher, titre) => { await va('nouveau'); await toucher(page.getByText('Juste du texte')); await page.getByLabel('Nom', { exact: true }).fill(titre); await page.getByLabel('Résumé en une phrase').fill('Essai.'); await page.locator('textarea').fill('Un texte.'); await toucher(page.getByRole('button', { name: 'Publier la fiche' })); await page.getByRole('heading', { level: 1, name: titre }).waitFor(); };

const pc = new Appareil(exe, 9333), avantEssai = / u0 (\S+\/\S+)/.exec(resume())?.[1];
try {
  vider(); await pc.lancer(CLAIR); const q = pc.p;
  await essai('archive neuve, faite par le PC', async () => { await creerArchive(pc); await q.getByRole('button', { name: 'Recopier les fiches' }).click(); await q.getByText('Tout est identique').waitFor({ timeout: 900_000 }); await pc.fermer(); await pc.lancer(); });
  const ordi = pc.p;
  adb('install', '-r', '-t', join(import.meta.dirname, '../android/app/build/outputs/apk/essai/app-essai.apk')); adb('reverse', 'tcp:18099', 'tcp:18099');
  appareil = (await _android.devices({ omitDriverInstall: true })).find((d) => d.serial() === serie);
  await lancer();

  // --- Ouvrir
  await essai('connexion : l’archive est vue, mais fermée', async () => {
    await p.getByLabel('Jeton').fill(FAUX); const d = p.getByLabel(/Dépôt/); if (await d.count()) { if (!(await d.first().isVisible())) await p.locator('summary').first().click(); await d.first().fill(SECRET); }
    await appuyer(p.getByRole('button', { name: 'Se connecter' })); await p.getByRole('heading', { name: 'Ouvrir mon Babel' }).waitFor(); await attendre(400); await photo('chiffre-ouvrir');
  });
  if (bilan.rates) throw new Error('sans connexion, la suite ne dirait rien');
  await essai('photographier le QR : l’appareil photo s’ouvre, et annuler ne bloque rien', async () => {
    await appuyer(p.getByRole('button', { name: /[Pp]hotographier/ })); await attendre(3000); const r = resume(); await photo('chiffre-photo');
    for (let i = 0; i < 3 && !resume().includes(PAQUET); i++) { sh('input keyevent BACK'); await attendre(1200); }
    if (r.includes(PAQUET) || !/camera/i.test(r)) throw new Error(`rien ne s’ouvre : ${r.trim()}`); if (!resume().includes(PAQUET)) throw new Error('l’app n’est pas revenue');
    const n = sh('content query --uri content://media/external/images/media --projection _id --where "_display_name LIKE \'babel-qr%\'"'); if (n.includes('Row')) throw new Error('une photo vide reste dans la galerie');
  });
  await essai('G3 : le téléphone ouvre avec le code du PC, mêmes chiffres des deux côtés', async () => {
    await pc.aller('appareils'); await ordi.getByRole('button', { name: 'Ajouter un appareil' }).click(); const code = await ordi.locator('.code-montre').innerText(); await ordi.locator('.qr').screenshot({ path: join(captures, 'chiffre-qr.png') });
    await p.getByLabel('Nom de cet appareil').fill('Téléphone d’essai'); await p.locator('input[type=file]').setInputFiles(join(captures, 'chiffre-qr.png'));
    const la = await p.locator('.chiffres').innerText(), ici = await ordi.locator('.confirmer .chiffres').innerText({ timeout: 40_000 }); if (la !== ici) throw new Error(`${la} et ${ici}`); await photo('chiffre-chiffres');
    await ordi.getByRole('button', { name: 'Accepter' }).click(); await p.locator('.carte').first().waitFor({ timeout: 40_000 }); await photo('chiffre-accueil'); return `code ${code.length} signes, lu dans le QR`;
  });

  // --- Lire
  let liste = [];
  await essai('A4 : tout est identique sur le PC et le téléphone', async () => {
    const a = await pc.moteur('charger', { connu: '' }), b = await moteur('charger', { connu: '' }); liste = b.fiches; let n = 0;
    if (a.fiches.length !== b.fiches.length || JSON.stringify(a.petits) !== JSON.stringify(b.petits)) throw new Error('listes différentes');
    for (const f of a.fiches) {
      const [x, y] = [await pc.moteur('fiche', { id: f.id, jeton: f.jeton }), await moteur('fiche', { id: f.id, jeton: f.jeton })]; if (JSON.stringify(x) !== JSON.stringify(y)) throw new Error(f.id);
      for (const z of x.pieces) { const d = { id: f.id, jeton: f.jeton, nom: z.nom }; if (await pc.moteur('empreinte', d) !== await moteur('empreinte', d)) throw new Error(`${f.id} : ${z.nom}`); n++; }
    }
    return `${a.fiches.length} fiches et ${n} fichiers`;
  });
  const catalogue = JSON.parse(brut(`repos/${CLAIR}/contents/catalogue.json`)), imagee = catalogue.entrees.find((e) => e.images.length > 1), modele = catalogue.entrees.find((e) => e.fichiers.some((f) => /\.stl$/i.test(f.nom)));
  await essai('images et modèle 3D déchiffrés', async () => {
    await aller(`fiche/${imagee.id}`); await p.waitForFunction(() => { const l = [...document.querySelectorAll('.guide img, .grande img')]; return l.length && l.some((i) => i.naturalWidth > 0); }); await attendre(300); await photo('chiffre-fiche');
    await aller(`fiche/${modele.id}`); await appuyer(p.getByRole('button', { name: 'Voir en 3D' })); const x = p.locator('.plein-barre p', { hasText: 'mm' }); await x.waitFor(); await attendre(600); await photo('chiffre-3d'); const m = await x.innerText(); sh('input keyevent BACK'); await p.locator('.modele').waitFor({ state: 'detached' }); return m;
  });
  const stl = modele.fichiers.find((x) => /\.stl$/i.test(x.nom)).nom.split('/').pop();
  await essai('STL téléchargé en un geste, aux mêmes octets', async () => {
    if (sh('ls /sdcard/Download').includes(stl)) throw new Error(`${stl} est déjà dans Téléchargements`);
    await appuyer(p.getByRole('button', { name: `Télécharger ${stl}` })); await p.locator('.avis', { hasText: 'est dans Téléchargements' }).waitFor();
    const f = liste.find((x) => x.id === modele.id), h = await moteur('empreinte', { id: f.id, jeton: f.jeton, nom: `fichiers/${stl}` }); if (sh(`sha256sum "/sdcard/Download/${stl}"`).slice(0, 64) !== h) throw new Error('octets différents');
  });

  // --- Écrire
  await essai('une fiche avec une photo, écrite sur le téléphone, lue sur le PC', async () => {
    await aller('nouveau'); await appuyer(p.getByText('Juste du texte')); await p.getByLabel('Nom', { exact: true }).fill('Photo du téléphone'); await p.getByLabel('Résumé en une phrase').fill('Prise dans le train.');
    const t = Date.now(); await p.locator('input[type=file][accept^=image]').last().setInputFiles('C:/Windows/Web/Wallpaper/Windows/img0.jpg'); await p.locator('.captures li').first().waitFor(); const encode = Date.now() - t;
    await appuyer(p.getByLabel(/relu/i).first()); const d = Date.now(); await appuyer(p.getByRole('button', { name: 'Publier la fiche' })); await p.getByRole('heading', { level: 1, name: 'Photo du téléphone' }).waitFor(); const publie = Date.now() - d;
    const f = (await pc.moteur('charger', { connu: '' })).fiches.find((x) => x.id === 'photo-du-telephone'); if (!f) throw new Error('absente du PC');
    const y = (await pc.moteur('fiche', { id: f.id, jeton: f.jeton })).pieces[0], e = { id: f.id, jeton: f.jeton, nom: y.nom }; if (await pc.moteur('empreinte', e) !== await moteur('empreinte', e)) throw new Error('image différente');
    return `${y.nom.split('.').pop()} ${Math.round(y.taille / 1000)} ko en ${encode} ms, publiée en ${publie} ms`;
  });
  await essai('un fichier de 6 Mo choisi dans le téléphone', async () => {
    const lourd = randomBytes(6_000_000), n = 'babel-essai-lourd.bin'; writeFileSync(join(captures, n), lourd); adb('push', join(captures, n), `/sdcard/Download/${n}`); sh(`am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE -d file:///sdcard/Download/${n}`); await attendre(1500);
    await aller('modifier/photo-du-telephone'); await appuyer(p.getByRole('radio', { name: 'Mes fichiers' })); await appuyer(p.getByRole('button', { name: 'Ajouter des fichiers' })); let pris = false;
    for (let i = 0; i < 8 && !pris; i++) {
      await attendre(800); sh('uiautomator dump /sdcard/babel-ecran.xml'); const b = /(?:text|content-desc)="[^"]*babel-essai-lourd\.bin[^"]*"[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/.exec(sh('cat /sdcard/babel-ecran.xml'));
      if (b) { sh(`input tap ${(+b[1] + +b[3]) / 2} ${(+b[2] + +b[4]) / 2}`); await attendre(1500); pris = resume().includes(PAQUET); } else if (i > 1) sh('input swipe 700 900 700 500 300');
    }
    if (!pris) { sh('input keyevent BACK'); throw new Error('introuvable dans le sélecteur'); }
    await p.locator('.fichiers li', { hasText: n }).waitFor(); const garder = p.getByLabel(/je garde ces fichiers|relu/i); for (const x of await garder.all()) if (!(await x.isChecked())) await appuyer(x);
    const t = Date.now(); await appuyer(p.getByRole('button', { name: 'Publier les modifications' })); await p.locator('.fiche-texte').waitFor({ timeout: 120_000 }); const ms = Date.now() - t;
    const f = (await pc.moteur('charger', { connu: '' })).fiches.find((x) => x.id === 'photo-du-telephone'), h = await pc.moteur('empreinte', { id: f.id, jeton: f.jeton, nom: `fichiers/${n}` }); if (h !== createHash('sha256').update(lourd).digest('hex')) throw new Error('octets différents'); return `${ms} ms`;
  });
  await essai('les deux à la fois ne perdent rien', async () => {
    await Promise.all([ecrire(ordi, (c) => pc.aller(c), (l) => l.click(), 'Venue du PC'), ecrire(p, aller, appuyer, 'Venue du téléphone')]);
    for (const m of [(n, d) => pc.moteur(n, d), moteur]) { const l = (await m('charger', { connu: '' })).fiches.map((x) => x.id); if (!l.includes('venue-du-pc') || !l.includes('venue-du-telephone')) throw new Error('une fiche manque'); }
  });
  await essai('conflit : la version du PC est montrée, rien n’est écrasé', async () => {
    await lancer('.carte'); await aller('modifier/venue-du-pc'); await p.locator('textarea').fill('Version du téléphone.'); await pc.aller('modifier/venue-du-pc'); await ordi.locator('textarea').fill('Version du PC.');
    await ordi.getByRole('button', { name: 'Publier les modifications' }).click(); await ordi.locator('.fiche-texte', { hasText: 'Version du PC.' }).waitFor(); await appuyer(p.getByRole('button', { name: 'Publier les modifications' })); await p.locator('.conflit', { hasText: 'Version du PC.' }).waitFor(); await photo('chiffre-conflit'); await appuyer(p.getByRole('button', { name: 'Garder l’autre' })); await p.locator('.guide', { hasText: 'Version du PC.' }).waitFor();
  });

  // --- Sobriété, hors ligne
  await essai('réouverture', async () => { await lancer('.carte'); await attendre(3000); demandes = 0; octets = 0; const l = []; for (let i = 0; i < 3; i++) l.push(await lancer('.carte')); await attendre(2000); const m = /TOTAL PSS:\s+(\d+)/.exec(sh(`dumpsys meminfo ${PAQUET}`))?.[1]; return `${l.join(', ')} ms, ${demandes / 3} demande(s) et ${Math.round(octets / 3)} octets par ouverture, ${Math.round(m / 1024)} Mo en mémoire`; });
  await essai('hors ligne : tout reste lisible, et l’app le dit', async () => {
    adb('reverse', '--remove', 'tcp:18099'); await lancer('.carte'); await p.locator('.bandeau', { hasText: 'Hors ligne' }).waitFor(); await aller(`fiche/${imagee.id}`); await p.waitForFunction(() => { const i = document.querySelector('.guide img, .grande img'); return i && i.naturalWidth > 0; }); await photo('chiffre-hors-ligne'); adb('reverse', 'tcp:18099', 'tcp:18099');
  });
  await essai('ni la page ni le journal ne gardent une clé ou un titre', async () => { const s = await p.evaluate(() => JSON.stringify(localStorage)); for (const m of ['AGE-SECRET', FAUX, 'Photo du téléphone', imagee.titre]) if (s.includes(m)) throw new Error(m); });
  await essai('G3 : retiré depuis le PC, le téléphone ne lit plus la suite', async () => {
    await lancer('.carte'); await pc.aller('appareils'); await ordi.getByRole('button', { name: 'Retirer Téléphone d’essai' }).click(); await ordi.getByRole('button', { name: 'Retirer cet appareil' }).click(); await ordi.locator('.avis', { hasText: 'Téléphone d’essai' }).waitFor();
    const x = await moteur('charger', { connu: '' }).then(() => 'ouverte', (e) => e.code); if (x !== 'appareilRetire') throw new Error(x); await lancer(); await p.locator('.bandeau', { hasText: 'a été retiré' }).waitFor(); await photo('chiffre-retire'); await appuyer(p.getByRole('button', { name: 'Ouvrir de nouveau' })); await p.getByRole('heading', { name: 'Ouvrir mon Babel' }).waitFor();
  });
  const crash = sh(`logcat -d -t 3000 | grep -E "FATAL EXCEPTION|AndroidRuntime.*${PAQUET}|libbabel.*signal" || true`).trim(); dire(!crash, 'aucun plantage', crash.slice(0, 200));
  try { sh(`content delete --uri content://media/external/downloads --where "_display_name='${stl}' AND owner_package_name='${PAQUET}'"`); } catch { /* absent */ }
} catch (e) { dire(false, 'essai interrompu', e.message); } finally {
  await appareil?.close().catch(() => {}); await pc.finir().catch(() => {});
  for (const a of [['uninstall', PAQUET], ['reverse', '--remove', 'tcp:18099']]) try { adb(...a); } catch { /* déjà fait */ }
  try { sh('rm -f /sdcard/babel-ecran.xml /sdcard/Download/babel-essai-lourd.bin'); } catch { /* absents */ }
  if (avantEssai && !resume().includes(avantEssai)) sh(`am start -n ${avantEssai}`);
  relais.close(); relais.closeAllConnections();
}
console.log(bilan.rates ? `\n${bilan.rates} point(s) à corriger.` : '\nTout est bon.');
process.exitCode = bilan.rates ? 1 : 0;
