// Essai de l'app Android sur un téléphone, sans compte GitHub : node tests/telephone.mjs <n° de série adb> <dossier de captures>
// Avant : gradlew assembleEssai. L'app d'essai s'installe à côté de la vraie, puis se désinstalle.
import { _android } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { join, resolve } from 'node:path';
import { FauxGithub } from '../src/coeur/faux-github.ts';

const [serie, captures] = process.argv.slice(2), PAQUET = 'io.github.josolf.babel.essai', JETON = randomUUID(), D = 'essai/babel';
const racine = resolve(import.meta.dirname, '../../exemple');
mkdirSync(captures, { recursive: true });
const adb = (...a) => execFileSync('adb', ['-s', serie, ...a], { maxBuffer: 1 << 28 }).toString();
const sh = (c) => adb('shell', c);
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

// --- Un faux GitHub, qui part de la bibliothèque d'exemple et accepte les modifications
const git = (...a) => execFileSync('git', a, { cwd: racine, maxBuffer: 1 << 28 });
const depart = {};
for (const c of git('ls-files', '-z', '-co', '--exclude-standard').toString().split('\0').filter(Boolean)) depart[c] = new Uint8Array(readFileSync(join(racine, c)));
const faux = await FauxGithub.avec(depart, D);
const gros = Buffer.alloc(3_000_000, 'babel'), empreinte = `sha256:${createHash('sha256').update(gros).digest('hex')}`;
const [cheminImage, image] = [...faux.fichiers].find(([c]) => c.startsWith('modeles-3d/support-routeur/images/'));
const cheminPng = Object.keys(depart).find((c) => /\.(webp|png)$/.test(c));
const lisezmoi = `# Outil public\n\nCe README vient d'un autre dépôt.\n\n![Une capture](docs/capture.webp)\n`;
const demandes = [];
let lectureSeule = false;
const corpsDe = async (q) => { const l = []; for await (const x of q) l.push(x); return Buffer.concat(l); };
const serveur = createServer(async (q, r) => {
  const c = decodeURIComponent(q.url.slice(1)), corps = await corpsDe(q); demandes.push(`${q.method} ${c}`);
  const json = (o, s = 200) => { r.writeHead(s, { 'content-type': 'application/json', 'x-ratelimit-remaining': '4000' }); r.end(JSON.stringify(o)); };
  if (c.startsWith('stockage/')) { r.writeHead(q.headers.authorization ? 400 : 200, { 'content-length': gros.length }); return r.end(gros); }
  if (q.headers.authorization !== `Bearer ${JETON}`) return json({ message: 'Bad credentials' }, 401);
  if (c === 'user') return json({ login: 'essai' });
  if (c === `repos/${D}`) return json({ private: true });
  if (q.method !== 'GET' && lectureSeule) return json({ message: 'Resource not accessible by personal access token' }, 403);
  const envoi = new RegExp(`^repos/${D}/releases/(\\d+)/assets\\?name=(.+)$`).exec(c);
  if (envoi && q.method === 'POST') { const a = { id: 900 + demandes.length, name: envoi[2], size: corps.length, digest: `sha256:${createHash('sha256').update(corps).digest('hex')}` }; faux.releases.find((x) => x.id === Number(envoi[1])).assets.push(a); return json(a, 201); }
  const m = /git\/blobs\/(\w{40})$/.exec(c);
  if (m && q.method === 'GET') { const b = faux.blobs.get(m[1]); r.writeHead(b ? 200 : 404); return r.end(b); }
  if (c.startsWith(`repos/${D}/`)) { const x = await faux.api(q.method, c, corps.length ? JSON.parse(corps) : undefined); if (x.statut === 204) { r.writeHead(204); return r.end(); } return json(x.corps, x.statut); }
  if (c === 'repos/localsend/localsend') return json({ private: false, description: 'Outil public' });
  if (c === 'repos/localsend/localsend/readme') return json({ path: 'README.md', content: Buffer.from(lisezmoi).toString('base64') });
  if (c.startsWith('repos/localsend/localsend/git/trees/')) return json({ tree: [{ path: 'docs/capture.webp', type: 'blob', sha: image, size: 1000 }] });
  if (c === 'repos/localsend/localsend/releases/latest') return json({ message: 'Not Found' }, 404);
  if (c === 'repos/camille/veilleuse') return json({ private: true });
  if (c === 'repos/camille/veilleuse/releases/latest') return json({ id: 1, tag_name: 'v1', assets: [{ id: 7, name: 'babel-essai.bin', size: gros.length, digest: empreinte }, { id: 8, name: 'babel-abime.bin', size: gros.length, digest: `sha256:${'0'.repeat(64)}` }] });
  if (/releases\/assets\/[78]$/.test(c)) { r.writeHead(302, { location: `http://127.0.0.1:18100/stockage/x` }); return r.end(); }
  json({ message: 'Not Found' }, 404);
});
const stockage = createServer(serveur.listeners('request')[0]);
await new Promise((r) => serveur.listen(18099, '127.0.0.1', r)); await new Promise((r) => stockage.listen(18100, '127.0.0.1', r));

let rates = 0, appareil, p;
const dire = (ok, quoi, plus = '') => { if (!ok) rates++; console.log(`${ok ? 'ok  ' : 'RATÉ'} ${quoi}${plus ? ` : ${plus}` : ''}`); };
const essai = async (quoi, f) => { try { dire(true, quoi, (await f()) ?? ''); } catch (e) { dire(false, quoi, String(e.message).split('\n').slice(0, 3).join(' ')); await photo(`rate-${rates}`).catch(() => {}); } };
const photo = async (nom) => writeFileSync(join(captures, `${nom}.png`), execFileSync('adb', ['-s', serie, 'exec-out', 'screencap', '-p'], { maxBuffer: 1 << 28 }));
// L'écran brut, sans la barre d'état ni les boutons : une capture de la page ne rafraîchit pas la 3D.
const milieu = () => { const b = execFileSync('adb', ['-s', serie, 'exec-out', 'screencap'], { maxBuffer: 1 << 28 }); return b.subarray(Math.round(b.length * .3), Math.round(b.length * .7)); };
async function lancer() {
  sh(`am force-stop ${PAQUET}`); sh(`am start -W -n ${PAQUET}/io.github.josolf.babel.Principale`);
  const t = Date.now();
  const vue = await appareil.webView({ socketName: `webview_devtools_remote_${sh(`pidof ${PAQUET}`).trim()}` });
  p = await vue.page(); p.setDefaultTimeout(15_000); p.on('pageerror', (e) => dire(false, 'erreur dans la page', e.message));
  await p.locator('main h1').waitFor();
  return Date.now() - t;
}
// Le clavier qui s'ouvre ou se ferme déplace la page : attendre qu'il soit parti avant d'appuyer.
const fermerClavier = async () => { if (await p.evaluate(() => { const a = document.activeElement, t = /INPUT|TEXTAREA/.test(a?.tagName ?? ''); if (t) a.blur(); return t; })) await pause(600); };
const appuyer = async (l) => { await fermerClavier(); await l.click(); };
const aller = (c) => p.evaluate((x) => { location.hash = x; }, `#/${c}`);
const resume = () => sh('dumpsys activity activities | grep -m1 topResumedActivity');

// Ce qui était à l'écran avant l'essai y revient à la fin.
const avantEssai = / u0 (\S+\/\S+)/.exec(sh('dumpsys activity activities | grep -m1 topResumedActivity'))?.[1];
try {
  adb('install', '-r', '-t', join(import.meta.dirname, '../android/app/build/outputs/apk/essai/app-essai.apk'));
  adb('reverse', 'tcp:18099', 'tcp:18099'); adb('reverse', 'tcp:18100', 'tcp:18100');
  appareil = (await _android.devices({ omitDriverInstall: true })).find((d) => d.serial() === serie);
  await lancer();
  await photo('tel-connexion');
  await essai('mauvais jeton : refusé avec un message', async () => { await p.getByLabel('Jeton').fill('faux'); await appuyer(p.getByRole('button', { name: 'Se connecter' })); await p.locator('[role=alert]', { hasText: 'expiré' }).waitFor(); });
  await essai('connexion', async () => { await p.getByLabel('Jeton').fill(JETON); await appuyer(p.getByRole('button', { name: 'Se connecter' })); await p.locator('.accueil-tete').waitFor(); await pause(600); await photo('tel-accueil'); });
  if (rates) throw new Error('sans connexion, la suite ne dirait rien');
  await essai('le jeton n’est écrit nulle part en clair, ni rendu à la page', async () => { if ((await p.evaluate(() => JSON.stringify(localStorage) + document.documentElement.outerHTML)).includes(JETON)) throw new Error('visible'); });
  const ms = await lancer();
  await essai('réouverture : toujours connecté', async () => { await p.locator('.accueil-tete').waitFor(); return `${ms} ms`; });
  await essai('recherche', async () => { await p.getByRole('searchbox').fill('impresion'); await p.locator('.carte', { hasText: 'Vase torsadé' }).waitFor(); });
  await essai('fiche avec images', async () => { await aller('fiche/support-routeur'); await p.waitForFunction(() => document.querySelector('.guide img') && [...document.querySelectorAll('.guide img')].slice(0, 1).every((i) => i.naturalWidth > 0)); await pause(400); await photo('tel-fiche'); });
  await essai('adresses piégées : refusées', async () => {
    const l = readFileSync(join(import.meta.dirname, '../../tests/pieges/adresses.txt'), 'utf8').split(/\r?\n/).filter((x) => x && !x.startsWith('#')).map((x) => x.replace('Ø', image))
      .filter((x) => new URL(`https://h/blob/${x}`).pathname !== `/blob/${image}.png`); // Le navigateur simplifie « a/../ » lui-même : il reste une adresse ordinaire.
    const recus = await p.evaluate((l) => Promise.all(l.map((x) => fetch(`/blob/${x}`).then((r) => [x, r.status], () => [x, 0]))), l), ouvertes = recus.filter(([, s]) => s === 200); if (ouvertes.length) throw new Error(ouvertes.join(' '));
    if (await p.evaluate((x) => fetch(`/blob/${x}.webp`).then((r) => r.status), image) !== 200) throw new Error('une vraie image est refusée aussi'); return `${l.length} adresses`;
  });
  await essai('README d’un autre dépôt, avec son image', async () => { await aller('fiche/localsend'); await p.locator('.readme', { hasText: 'autre dépôt' }).waitFor(); await p.waitForFunction(() => document.querySelector('.readme img')?.naturalWidth > 0); });
  await essai('modèle 3D, tourné au doigt', async () => {
    await aller('fiche/support-telephone'); await appuyer(p.getByRole('button', { name: 'Voir en 3D' })); const t = p.locator('.plein-barre p', { hasText: 'mm' }); await t.waitFor(); await pause(700); await photo('tel-3d');
    const avant = milieu(), [l, h] = /(\d+)x(\d+)/.exec(sh('dumpsys window displays | grep -oE "cur=[0-9]+x[0-9]+"')).slice(1).map(Number);
    sh(`input swipe ${Math.round(l * .4)} ${Math.round(h * .4)} ${Math.round(l * .65)} ${Math.round(h * .45)} 300`); await pause(500);
    if (avant.equals(milieu())) throw new Error('le modèle n’a pas bougé'); await photo('tel-3d-tourne'); return t.innerText();
  });
  await essai('bouton retour : ferme la fenêtre, puis revient d’une page', async () => {
    sh('input keyevent BACK'); await p.locator('.modele').waitFor({ state: 'detached' });
    if (!(await p.evaluate(() => location.hash)).includes('support')) throw new Error('la fiche a été quittée trop tôt');
    sh('input keyevent BACK'); await p.waitForFunction(() => location.hash.includes('localsend'));
    await aller(''); await pause(300);
  });
  await essai('téléchargement : redirection sans le jeton, empreinte vérifiée', async () => {
    await aller('fiche/veilleuse'); await appuyer(p.getByRole('button', { name: 'Télécharger babel-essai.bin' })); await p.locator('.avis', { hasText: 'est dans Téléchargements' }).waitFor();
    const s = sh('sha256sum /sdcard/Download/babel-essai.bin').slice(0, 64); if (`sha256:${s}` !== empreinte) throw new Error('fichier différent');
  });
  await essai('fichier abîmé : refusé, rien ne reste', async () => {
    await appuyer(p.getByRole('button', { name: 'Télécharger babel-abime.bin' })); await p.locator('.avis', { hasText: 'empreinte' }).waitFor(); await pause(300);
    if (sh('ls -a /sdcard/Download').includes('babel-abime')) throw new Error('un reste est dans Téléchargements');
  });
  await essai('petit fichier de l’archive', async () => { await aller('fiche/trier-telechargements'); await appuyer(p.getByRole('button', { name: /Télécharger trier-telechargements/ })); await p.locator('.avis', { hasText: 'trier-telechargements.ps1 est dans' }).waitFor(); });
  // --- Modifier
  await essai('modifier une fiche', async () => {
    await aller('fiche/detartrer-cafetiere'); await appuyer(p.getByRole('link', { name: 'Modifier' }));
    const z = p.getByLabel('Texte du guide'); await z.fill(`${await z.inputValue()}\n\nAjouté depuis le téléphone\n`); await pause(400); await photo('tel-modifier'); await fermerClavier();
    await appuyer(p.getByRole('button', { name: 'Publier les modifications' })); await p.locator('.guide', { hasText: 'Ajouté depuis le téléphone' }).waitFor();
    if (!faux.lire('procedures/detartrer-cafetiere/README.md').includes('Ajouté depuis le téléphone')) throw new Error('absent du dépôt'); return faux.messages[0];
  });
  await essai('le clavier ne cache pas le texte', async () => {
    await aller('modifier/detartrer-cafetiere'); const z = p.getByLabel('Texte du guide'); await z.waitFor(); await z.scrollIntoViewIfNeeded(); await z.click(); await pause(1500); await photo('tel-clavier');
    const v = await p.evaluate(() => ({ h: innerHeight, e: screen.height })); await fermerClavier(); sh('input keyevent BACK'); await pause(500); return `${v.h} px visibles sur ${v.e}`;
  });
  await essai('créer une fiche dans un nouveau rayon, avec une image et un fichier', async () => {
    await aller('nouveau?categorie=listes'); await p.getByLabel('Nom', { exact: true }).fill('Mots du téléphone'); await p.getByLabel('Résumé en une phrase').fill('Une liste écrite dans le train.');
    await p.getByLabel('Texte du guide').fill('- un\n- deux\n'); await fermerClavier();
    await p.locator('input[type=file]').last().setInputFiles({ name: 'photo.png', mimeType: 'image/png', buffer: Buffer.from(faux.blobs.get(image)) }).catch(() => { throw new Error('image refusée'); });
    await p.locator('.captures img').first().waitFor(); await appuyer(p.getByText('J\'ai relu les captures')); await photo('tel-nouveau');
    await appuyer(p.getByRole('button', { name: 'Publier la fiche' })); await p.getByRole('heading', { level: 1, name: 'Mots du téléphone', exact: true }).waitFor();
    const l = [...faux.fichiers.keys()].filter((c) => c.startsWith('listes/')); if (!l.some((c) => c.endsWith('.webp'))) throw new Error('image absente'); if (!faux.lire('README.md').includes('Mots du téléphone')) throw new Error('index pas à jour'); return l.join(', ');
  });
  await essai('les sélecteurs du téléphone s’ouvrent, et annuler ne bloque rien', async () => {
    await aller('modifier/mots-du-telephone'); await p.getByRole('button', { name: 'Ajouter des images' }).waitFor();
    for (const b of ['Ajouter des images', 'Ajouter des fichiers']) { await appuyer(p.getByRole('button', { name: b })); await pause(1800); const r = resume(); sh('input keyevent BACK'); await pause(900); if (r.includes(PAQUET)) throw new Error(`« ${b} » n’ouvre rien`); if (!resume().includes(PAQUET)) { sh('input keyevent BACK'); await pause(900); } }
    if (!resume().includes(PAQUET)) throw new Error('l’app n’est pas revenue'); await appuyer(p.getByRole('button', { name: 'Abandonner' }));
  });
  await essai('vrai sélecteur : une photo, un petit fichier et un gros', async () => {
    const petit = Buffer.from('petit fichier'), lourd = Buffer.alloc(6_000_000, 'lourd'), depot = {}; lourd.write('%PDF-1.7 << /Author (Ada Lovelace) >>\n'); // Son auteur n'est visible que si la lecture par morceaux marche.
    for (const [n, b] of [['babel-essai-photo.webp', Buffer.from(depart[cheminPng])], ['babel-essai-petit.txt', petit], ['babel-essai-lourd.bin', lourd]]) { const l = join(captures, n); writeFileSync(l, b); adb('push', l, `/sdcard/Download/${n}`); sh(`am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE -d file:///sdcard/Download/${n}`); depot[n] = b; }
    await pause(1500); await aller('modifier/mots-du-telephone'); await p.getByRole('radio', { name: 'Mes fichiers' }).check();
    const prendre = async (bouton, n) => {
      await appuyer(p.getByRole('button', { name: bouton }));
      for (let i = 0; i < 8; i++) {
        await pause(700); if (avantEssai && resume().includes(avantEssai)) throw new Error(`${avantEssai} est repassée devant pendant l'essai`); sh('uiautomator dump /sdcard/babel-ecran.xml');
        const x = sh('cat /sdcard/babel-ecran.xml'), b = new RegExp(`(?:text|content-desc)="[^"]*${n.replace('.', '\\.')}[^"]*"[^>]*bounds="\\[(\\d+),(\\d+)\\]\\[(\\d+),(\\d+)\\]"`).exec(x);
        if (b) { sh(`input tap ${(+b[1] + +b[3]) / 2} ${(+b[2] + +b[4]) / 2}`); await pause(1500); if (resume().includes(PAQUET)) return; }
        else if (i > 1) sh('input swipe 700 900 700 500 300'); // Le sélecteur suit l'orientation du téléphone : en paysage, la liste dépasse.
      }
      await photo(`selecteur-${n}`); sh('input keyevent BACK'); throw new Error(`${n} introuvable dans le sélecteur`);
    };
    // Le sélecteur de photos d'Android ne montre pas les noms : prendre la plus récente, puis valider.
    const toucher = (motif) => { sh('uiautomator dump /sdcard/babel-ecran.xml'); const n = sh('cat /sdcard/babel-ecran.xml').match(/<node [^>]*>/g).find((x) => motif.test(x)), b = n && /bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/.exec(n); if (b) sh(`input tap ${(+b[1] + +b[3]) / 2} ${(+b[2] + +b[4]) / 2}`); return !!b; };
    await appuyer(p.getByRole('button', { name: 'Ajouter des images' })); await pause(2500);
    if (!toucher(/content-desc="(Photo|Image|Élément)[^"]*\d[^"]*"/)) { await photo('selecteur-photo'); writeFileSync(join(captures, 'selecteur.xml'), sh('cat /sdcard/babel-ecran.xml')); sh('input keyevent BACK'); throw new Error('aucune photo à toucher'); }
    await pause(1000); if (!toucher(/text="(Ajouter|OK|Terminé|Sélectionner)[^"]*"/)) { writeFileSync(join(captures, 'selecteur.xml'), sh('cat /sdcard/babel-ecran.xml')); sh('input keyevent BACK'); throw new Error('pas de bouton pour valider'); } await p.locator('.captures li').nth(1).waitFor();
    await prendre('Ajouter des fichiers', 'babel-essai-petit.txt'); await p.locator('.fichiers li', { hasText: 'babel-essai-petit.txt' }).waitFor();
    await prendre('Ajouter des fichiers', 'babel-essai-lourd.bin'); await p.locator('.fichiers li', { hasText: 'envoyé à la publication' }).waitFor(); await p.locator('.constats', { hasText: 'Ada Lovelace' }).waitFor(); await appuyer(p.getByLabel(/je garde ces fichiers/)); await photo('tel-fichiers');
    await p.getByText('J\'ai relu les captures').click(); await appuyer(p.getByRole('button', { name: 'Publier les modifications' })); await p.getByRole('heading', { level: 1, name: 'Mots du téléphone', exact: true }).waitFor({ timeout: 40_000 });
    if (faux.lire('listes/mots-du-telephone/fichiers/babel-essai-petit.txt') !== String(petit)) throw new Error('petit fichier différent');
    const a = faux.releases.find((r) => r.tag_name === 'mots-du-telephone')?.assets[0]; if (a?.size !== lourd.length || a.digest !== `sha256:${createHash('sha256').update(lourd).digest('hex')}`) throw new Error('gros fichier différent');
    return `${a.name}, ${a.size} octets`;
  });
  await essai('brouillon retrouvé après fermeture de l’app', async () => {
    await aller('modifier/mots-du-telephone'); await p.getByLabel('Texte du guide').fill('- brouillon gardé\n'); await pause(1200); await lancer(); await aller('modifier/mots-du-telephone');
    await p.getByRole('heading', { name: 'Un brouillon t\'attend' }).waitFor(); await photo('tel-brouillon'); await appuyer(p.getByRole('button', { name: /Reprendre/ })); if (!(await p.getByLabel('Texte du guide').inputValue()).includes('brouillon gardé')) throw new Error('texte perdu');
    await appuyer(p.getByRole('button', { name: 'Abandonner' })); await p.locator('.guide', { hasText: 'deux' }).waitFor();
  });
  await essai('modifiée ailleurs entre-temps : rien n’est écrasé', async () => {
    await aller('modifier/mots-du-telephone'); await p.getByLabel('Texte du guide').fill('- ma version\n'); await faux.ailleurs({ 'listes/mots-du-telephone/README.md': faux.lire('listes/mots-du-telephone/README.md').replace('- un', '- version du PC') });
    await appuyer(p.getByRole('button', { name: 'Publier les modifications' })); await p.locator('.conflit').waitFor(); if (!faux.lire('listes/mots-du-telephone/README.md').includes('version du PC')) throw new Error('écrasée');
    await appuyer(p.getByRole('button', { name: 'Garder celle de GitHub' })); await p.locator('.guide', { hasText: 'version du PC' }).waitFor();
  });
  await essai('jeton en lecture seule : message clair, brouillon gardé', async () => {
    lectureSeule = true; await aller('modifier/mots-du-telephone'); await p.getByLabel('Texte du guide').fill('- refusé\n'); await appuyer(p.getByRole('button', { name: 'Publier les modifications' }));
    const t = p.locator('.publier [role=alert]'); await t.waitFor(); const m = await t.innerText(); lectureSeule = false; await appuyer(p.getByRole('button', { name: 'Abandonner' })); if (!m.includes('Contents')) throw new Error(m); return m;
  });
  await essai('archiver, puis supprimer', async () => {
    await aller('fiche/mots-du-telephone'); await appuyer(p.getByText('Archiver ou supprimer')); await appuyer(p.getByRole('button', { name: 'Archiver', exact: true })); await p.locator('.etats', { hasText: 'archivée' }).waitFor();
    await appuyer(p.getByRole('button', { name: 'Supprimer définitivement…' })); await p.getByLabel(/Pour confirmer/).fill('Mots du téléphone'); await fermerClavier(); await appuyer(p.getByRole('button', { name: 'Supprimer définitivement', exact: true }));
    await p.locator('.accueil-tete').waitFor(); if ([...faux.fichiers.keys()].some((c) => c.includes('mots-du-telephone'))) throw new Error('encore là');
  });
  await essai('ouverte ailleurs : revenir dans l’app montre les nouveautés', async () => {
    await faux.ailleurs({ 'notes/depuis-le-pc/README.md': '---\ntitre: Depuis le PC\nresume: Une note.\nsource: { type: aucune }\n---\n\nBonjour.\n' });
    await pause(15_500); sh('input keyevent HOME'); await pause(1500); sh(`am start -n ${PAQUET}/io.github.josolf.babel.Principale`); await p.locator('.carte', { hasText: 'Depuis le PC' }).waitFor();
  });
  await essai('hors ligne : l’archive reste lisible et l’app le dit', async () => {
    adb('reverse', '--remove', 'tcp:18099'); await lancer(); await p.locator('.bandeau', { hasText: 'Hors ligne' }).waitFor({ timeout: 30_000 }); await aller('fiche/support-routeur'); await p.locator('.guide h2').first().waitFor(); await pause(300); await photo('tel-hors-ligne'); adb('reverse', 'tcp:18099', 'tcp:18099');
  });
  await essai('tour, chroma et heure du décor', async () => {
    await lancer(); await aller('reglages'); await appuyer(p.getByRole('button', { name: 'Soir', exact: true })); await p.getByRole('radio', { name: 'Le Grand Arbre' }).check({ force: true }); await p.getByRole('radio', { name: 'Automne' }).check({ force: true });
    await p.waitForFunction(() => document.querySelectorAll('.tours img').length === 19 && [...document.querySelectorAll('.tours img')].every((i) => i.naturalWidth === 768));
    await aller(''); await p.waitForFunction(() => /blob:/.test(document.querySelector('.accueil-tete')?.style.backgroundImage)); await pause(400); await photo('tel-tour');
  });
  await essai('déconnexion', async () => { await lancer(); await aller('reglages'); await pause(300); await photo('tel-reglages'); await appuyer(p.getByRole('button', { name: 'Se déconnecter' })); await p.getByLabel('Jeton').waitFor(); await lancer(); await p.getByLabel('Jeton').waitFor(); });
  await essai('retour depuis l’accueil : quitte l’app', async () => {
    // Une bulle d'aide de Samsung peut prendre la touche retour à la place de l'app : un toucher en haut de l'écran la ferme.
    if (!sh('dumpsys window | grep mCurrentFocus').includes(PAQUET)) { sh('input tap 540 60'); await pause(800); }
    sh('input keyevent BACK'); await pause(1200); if (resume().includes(PAQUET)) throw new Error('toujours au premier plan'); });
  const crash = sh(`logcat -d -t 3000 | grep -E "FATAL EXCEPTION|AndroidRuntime.*${PAQUET}" || true`).trim(); dire(!crash, 'aucun plantage', crash.slice(0, 200));
} catch (e) { dire(false, 'essai interrompu', e.message); } finally {
  await appareil?.close().catch(() => {});
  for (const f of ['babel-essai.bin', 'trier-telechargements.ps1']) try { sh(`content delete --uri content://media/external/downloads --where "_display_name='${f}' AND owner_package_name='${PAQUET}'"; true`); } catch { /* absent */ }
  for (const a of [['uninstall', PAQUET], ['reverse', '--remove', 'tcp:18099'], ['reverse', '--remove', 'tcp:18100']]) try { adb(...a); } catch { /* déjà fait */ }
  try { sh('rm -f /sdcard/babel-ecran.xml /sdcard/Download/babel-essai-photo.webp /sdcard/Download/babel-essai-petit.txt /sdcard/Download/babel-essai-lourd.bin'); } catch { /* absents */ }
  if (avantEssai && !resume().includes(avantEssai)) sh(`am start -n ${avantEssai}`);
  serveur.close(); stockage.close(); serveur.closeAllConnections(); stockage.closeAllConnections();
}
console.log(rates ? `\n${rates} point(s) à corriger.` : '\nTout est bon.');
process.exitCode = rates ? 1 : 0;
