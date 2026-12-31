// L'archive chiffrée avec la vraie fenêtre et le vrai GitHub : node tests/vraie-chiffree.mjs <babel.exe> <dossier de captures>
// Recopie « <compte>/babel-test » (en clair, jamais modifié) vers « <compte>/babel-test-archive » (privé, jetable, remis à vide à chaque essai).
// Deux dossiers de données jouent deux appareils. Aucun autre dépôt n'est touché.
import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { Appareil, bilan, brut, CLAIR, creerArchive, dire, essai, gh, SECRET, vider } from './commun-chiffree.mjs';

const [exe, captures] = process.argv.slice(2);
mkdirSync(captures, { recursive: true });
const recus = [], telechargement = (n) => join(homedir(), 'Downloads', n);
const pc = new Appareil(exe, 9333), autre = new Appareil(exe, 9334);
let mots = [];
try {
  dire(true, 'dépôt chiffré d’essai', vider() ? 'vidé' : 'sera créé par l’app');
  const avant = JSON.parse(gh(`repos/${CLAIR}/commits/main`)).sha, catalogue = JSON.parse(brut(`repos/${CLAIR}/contents/catalogue.json`)), total = catalogue.entrees.length + catalogue.parcours.length;
  await pc.lancer(CLAIR);
  const p = pc.p;

  // --- La recopie
  await essai('A4 : nouveau dépôt privé, huit mots, trois retapés', async () => {
    if (catalogue.parcours.length) { await pc.aller(`parcours/${catalogue.parcours[0].id}`); await p.locator('.etapes input:not(:disabled)').first().check(); }
    mots = await creerArchive(pc, join(captures, 'chiffree-mots.png'));
  });
  await essai(`A4 : ${total} fiches recopiées et comparées`, async () => {
    const t = Date.now(); await p.getByRole('button', { name: 'Recopier les fiches' }).click();
    const fin = p.getByText('Tout est identique').or(p.locator('main [role=alert]')); await fin.first().waitFor({ timeout: 900_000 }); await p.screenshot({ path: join(captures, 'chiffree-recopie.png') });
    const x = await fin.first().textContent(); if (!x.includes('Tout est identique')) throw new Error(await p.locator('main').innerText().then((s) => s.replace(/\s+/g, ' ').slice(-600)));
    return `${x} ${Math.round((Date.now() - t) / 1000)} s`;
  });
  await essai('A4 : l’ancien dépôt n’a pas changé', () => { if (JSON.parse(gh(`repos/${CLAIR}/commits/main`)).sha !== avant) throw new Error('un commit est apparu'); });
  await essai('A2 : GitHub ne voit aucun mot des fiches, ni leur nom', () => {
    const d = join(pc.donnees, 'clone'); execFileSync('gh', ['repo', 'clone', SECRET, d], { stdio: 'pipe' });
    const mots = catalogue.entrees.flatMap((e) => [e.titre, e.id, e.resume]).filter((x) => x.length > 5), lus = [];
    const voir = (x) => { for (const f of readdirSync(x, { withFileTypes: true })) { if (f.name === '.git') continue; const c = join(x, f.name); if (f.isDirectory()) voir(c); else { const s = readFileSync(c, 'latin1') + c.slice(d.length), u = Buffer.from(s, 'latin1').toString('utf8'); lus.push(c); for (const m of mots) if (u.includes(m)) throw new Error(`« ${m} » lisible dans ${f.name}`); } } };
    voir(d); const m = execFileSync('git', ['-C', d, 'log', '--format=%s'], { encoding: 'utf8' }).trim().split('\n').slice(0, -1); if (m.some((x) => x !== 'Babel')) throw new Error(`message de commit : ${m}`);
    return `${lus.length} fichiers`;
  });

  // --- Lire
  await pc.fermer();
  const ms = await pc.lancer(); let q = pc.p;
  dire(ms < 2000, 'démarrage, archive déjà ouverte', `${ms} ms`);
  await q.waitForFunction(() => document.querySelectorAll('.carte').length); await q.screenshot({ path: join(captures, 'chiffree-accueil.png') });
  const imagee = catalogue.entrees.find((e) => e.images.length > 1), modele = catalogue.entrees.find((e) => e.fichiers.some((f) => /\.stl$/i.test(f.nom)));
  await essai('images déchiffrées', async () => { await pc.aller(`fiche/${imagee.id}`); await q.waitForFunction(() => { const l = [...document.querySelectorAll('.guide img, .grande img')]; return l.length && l.every((i) => i.naturalWidth > 0); }); });
  await essai('modèle 3D depuis l’archive compacte', async () => { await pc.aller(`fiche/${modele.id}`); await q.getByRole('button', { name: 'Voir en 3D' }).click(); const x = q.locator('.plein-barre p', { hasText: 'mm' }); await x.waitFor(); const r = await x.innerText(); await q.keyboard.press('Escape'); return r; });
  await essai('STL téléchargé en un clic, aux mêmes octets', async () => {
    const f = modele.fichiers.find((x) => /\.stl$/i.test(x.nom)).nom, court = f.split('/').pop(); if (existsSync(telechargement(court))) throw new Error(`${court} existe déjà dans Téléchargements`); recus.push(court);
    const fini = q.locator('.avis', { hasText: 'Téléchargements' }).last(); await q.getByRole('button', { name: `Télécharger ${court}` }).click(); await fini.waitFor();
    const h = (o) => createHash('sha256').update(o).digest('hex'), vrai = Buffer.from(JSON.parse(gh(`repos/${CLAIR}/contents/${modele.categorie}/${modele.id}/fichiers/${f}`)).content, 'base64');
    if (h(readFileSync(telechargement(court))) !== h(vrai)) throw new Error('octets différents'); return `${Math.round(vrai.length / 1000)} ko`;
  });
  await essai('PDF et ZIP depuis l’archive', async () => {
    for (const [b, x, n] of [['Enregistrer en PDF', 'PDF enregistré', `${imagee.id}.pdf`], ['Enregistrer en ZIP', 'ZIP enregistré', `${imagee.id}.zip`]]) {
      if (existsSync(telechargement(n))) throw new Error(`${n} existe déjà dans Téléchargements`); recus.push(n);
      await pc.aller(`fiche/${imagee.id}`); await q.getByRole('button', { name: 'Partager', exact: true }).click(); const fini = q.locator('.avis', { hasText: x }).last(); await q.getByRole('button', { name: b }).click(); await fini.waitFor({ timeout: 60_000 });
    }
  });

  // --- Écrire, revenir, jeter
  await essai('créer, modifier, revenir à la première version', async () => {
    await pc.aller('nouveau'); await q.getByText('Juste du texte').click(); await q.getByLabel('Nom', { exact: true }).fill('Zibeline secrète'); await q.getByLabel('Résumé en une phrase').fill('Une fiche jetable.'); await q.locator('textarea').fill('## Étapes\n\nPremière version.');
    let t = Date.now(); await q.getByRole('button', { name: 'Publier la fiche' }).click(); await q.getByRole('heading', { level: 1, name: 'Zibeline secrète' }).waitFor(); const cree = Date.now() - t;
    await pc.aller('modifier/zibeline-secrete'); await q.locator('textarea').fill('## Étapes\n\nDeuxième version.'); await q.getByRole('button', { name: 'Publier les modifications' }).click(); await q.getByText('Deuxième version.').waitFor();
    await q.getByText('Versions précédentes').click(); await q.getByRole('button', { name: 'Voir ce qui a changé' }).click(); await q.locator('.diff ins').first().waitFor(); await q.screenshot({ path: join(captures, 'chiffree-historique.png') });
    await q.getByRole('button', { name: 'Revenir à cette version' }).click(); await q.locator('.fiche-texte .guide', { hasText: 'Première version.' }).waitFor(); return `publier : ${cree} ms`;
  });
  await essai('photo en AVIF, capture de texte en WebP', async () => {
    const photo = 'C:/Windows/Web/Wallpaper/Windows/img0.jpg', texte = join(captures, 'chiffree-historique.png'); if (!existsSync(photo)) return 'aucune photo sur ce PC';
    await pc.aller('nouveau'); await q.getByText('Juste du texte').click(); await q.getByLabel('Nom', { exact: true }).fill('Photos'); await q.getByLabel('Résumé en une phrase').fill('Deux images.');
    const t = Date.now(); await q.locator('input[type=file][accept^=image]').last().setInputFiles([photo, texte]); await q.locator('.captures li').nth(1).waitFor(); const ms = Date.now() - t;
    await q.getByLabel(/aucun mot de passe|relu/i).first().check(); await q.getByRole('button', { name: 'Publier la fiche' }).click(); await q.getByRole('heading', { level: 1, name: 'Photos' }).waitFor();
    const e = (await pc.moteur('charger', { connu: '' })).fiches.find((x) => x.id === 'photos'), l = (await pc.moteur('fiche', { id: 'photos', jeton: e.jeton })).pieces; await q.waitForFunction(() => { const i = document.querySelector('.grande img'); return i && i.naturalWidth > 0; });
    if (!/avif$/.test(l[0].nom) || !/webp$/.test(l[1].nom)) throw new Error(JSON.stringify(l)); return `${l.map((x) => `${x.nom.split('.').pop()} ${Math.round(x.taille / 1000)} ko`).join(', ')}, ${ms} ms`;
  });
  await essai('corbeille et retour', async () => {
    await pc.aller('fiche/zibeline-secrete'); await q.getByText('Première version.').waitFor();
    await q.getByText('Archiver ou supprimer').click(); await q.getByRole('button', { name: 'Mettre à la corbeille' }).click(); await q.locator('.avis', { hasText: 'corbeille' }).waitFor();
    await pc.aller('corbeille'); await q.getByRole('button', { name: 'Remettre Zibeline secrète' }).click(); await q.locator('.avis', { hasText: 'de retour' }).waitFor(); await pc.aller('fiche/zibeline-secrete'); await q.getByText('Première version.').waitFor();
  });
  await essai('sous-rayon créé et déplacé', async () => {
    await pc.aller('modifier/zibeline-secrete'); await q.getByRole('combobox', { name: /^Catégorie/ }).selectOption('+'); await q.getByRole('combobox', { name: /^Dans/ }).selectOption('notes'); await q.getByLabel('Nom de la catégorie').fill('Animaux'); await q.getByRole('button', { name: 'Publier les modifications' }).click();
    await q.locator('.chemin li', { hasText: 'Animaux' }).waitFor(); await pc.aller('recherche?categorie=notes/animaux'); await q.getByRole('button', { name: 'Modifier ce rayon' }).click(); await q.getByRole('combobox', { name: /^Son emplacement/ }).selectOption('listes'); await q.getByRole('button', { name: 'Enregistrer', exact: true }).click(); await q.locator('.avis', { hasText: 'Le rayon' }).waitFor();
    await pc.aller('fiche/zibeline-secrete'); return (await q.locator('.chemin').innerText()).replace(/\s+/g, ' ');
  });

  // --- Deux appareils
  await essai('G3 : un deuxième appareil ouvre avec le code, mêmes chiffres des deux côtés', async () => {
    await autre.lancer(SECRET); const r = autre.p; await r.getByRole('heading', { name: 'Ouvrir mon Babel' }).waitFor(); await r.screenshot({ path: join(captures, 'chiffree-ouvrir.png') });
    await pc.aller('appareils'); await q.getByRole('button', { name: 'Ajouter un appareil' }).click(); const code = await q.locator('.code-montre').innerText(); await q.locator('.qr').screenshot({ path: join(captures, 'chiffree-qr.png') });
    await r.getByLabel('Nom de cet appareil').fill('Deuxième appareil');
    // Le QR photographié : l'image affichée par l'autre écran.
    await r.locator('input[type=file]').setInputFiles(join(captures, 'chiffree-qr.png'));
    const la = await r.locator('.chiffres').innerText(), ici = await q.locator('.confirmer .chiffres').innerText({ timeout: 30_000 }); if (la !== ici) throw new Error(`${la} et ${ici}`);
    await q.getByRole('button', { name: 'Accepter' }).click(); await r.locator('.carte').first().waitFor({ timeout: 40_000 }); return `code ${code.length} signes, lu dans le QR`;
  });
  await essai('ce que l’un écrit, l’autre le voit ; les deux à la fois ne perdent rien', async () => {
    const r = autre.p, ecrire = async (a, titre) => { await a.aller('nouveau'); await a.p.getByText('Juste du texte').click(); await a.p.getByLabel('Nom', { exact: true }).fill(titre); await a.p.getByLabel('Résumé en une phrase').fill('Essai.'); await a.p.locator('textarea').fill('Un texte.'); await a.p.getByRole('button', { name: 'Publier la fiche' }).click(); await a.p.getByRole('heading', { level: 1, name: titre }).waitFor(); };
    await Promise.all([ecrire(pc, 'Venue du premier'), ecrire(autre, 'Venue du second')]);
    for (const a of [pc, autre]) { const e = await a.moteur('charger', { connu: '' }); const ids = e.fiches.map((x) => x.id); if (!ids.includes('venue-du-premier') || !ids.includes('venue-du-second')) throw new Error('une fiche manque'); }
    void r;
  });
  await essai('conflit : la modification de l’autre est montrée, rien n’est écrasé', async () => {
    const r = autre.p; await pc.aller('modifier/venue-du-premier'); await autre.aller(''); await r.reload(); await r.locator('.carte').first().waitFor(); await autre.aller('modifier/venue-du-premier');
    await q.locator('textarea').fill('Version du premier.'); await r.locator('textarea').fill('Version du second.');
    await q.getByRole('button', { name: 'Publier les modifications' }).click(); await q.locator('.fiche-texte', { hasText: 'Version du premier.' }).waitFor(); await r.getByRole('button', { name: 'Publier les modifications' }).click(); await r.locator('.conflit').waitFor({ timeout: 15_000 }).catch(async () => { throw new Error((await r.locator('main').innerText()).replace(/\s+/g, ' ').slice(-500)); }); if (!(await r.locator('.conflit').innerText()).includes('Version du premier.')) throw new Error('l’autre version n’est pas montrée');
  });
  await essai('G3 : retiré, l’appareil ne peut plus ouvrir', async () => {
    await pc.aller('appareils'); await q.getByRole('button', { name: 'Retirer Deuxième appareil' }).click(); await q.getByRole('button', { name: 'Retirer cet appareil' }).click(); await q.locator('.avis', { hasText: 'Deuxième appareil' }).waitFor();
    const x = await autre.p.evaluate(() => window.__TAURI_INTERNALS__.invoke('moteur', { nom: 'charger', donnees: { connu: '' } }).then(() => 'ouverte', (e) => e.code)); if (x !== 'appareilRetire') throw new Error(x);
  });
  await essai('G2 : les huit mots rouvrent la bibliothèque, un mot faux non', async () => {
    await autre.finir(); autre.donnees = mkdtempSync(join(tmpdir(), 'babel-essai-')); await autre.lancer(SECRET); const r = autre.p;
    await r.getByLabel(/Les huit mots/).fill([...mots.slice(1), mots[0]].join(' ')); await r.getByRole('button', { name: 'Ouvrir', exact: true }).click(); await r.getByRole('alert').waitFor();
    await r.getByLabel(/Les huit mots/).fill(mots.join(' ')); await r.getByRole('button', { name: 'Ouvrir', exact: true }).click(); await r.locator('.carte').first().waitFor();
  });
  await essai('vérifier relit tout', async () => { const l = await autre.moteur('verifier', { suivi: 'x' }); if (l.length) throw new Error(JSON.stringify(l)); });
  await essai('31 : alléger après une copie vérifiée', async () => {
    const n = () => Number(/page=(\d+)>; rel="last"/.exec(gh(`repos/${SECRET}/commits?per_page=1`, '-i'))?.[1] ?? 1), a = n();
    await pc.aller('reglages'); await q.locator('summary', { hasText: 'Alléger' }).click(); await q.getByRole('button', { name: /^Alléger/ }).click(); await q.getByRole('button', { name: 'Copier, puis alléger' }).click(); await q.locator('.avis', { hasText: 'allégé' }).waitFor({ timeout: 300_000 });
    const b = n(); if (b !== 1) throw new Error(`${b} commits`); const l = await pc.moteur('verifier', { suivi: 'x' }); if (l.length) throw new Error(JSON.stringify(l)); return `${a} commits, puis ${b}`;
  });
  // --- L'outil en ligne de commande, un appareil comme un autre
  const outil = join(import.meta.dirname, '../../cli/target/release/babel.exe'), chez = mkdtempSync(join(tmpdir(), 'babel-essai-')), sortie = mkdtempSync(join(tmpdir(), 'babel-essai-'));
  const babel = (a, plus = {}) => execFileSync(outil, a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 1 << 28, env: { ...process.env, BABEL_CLI_DONNEES: chez, ...plus } }).trim();
  const refus = (a, plus) => { try { babel(a, plus); } catch (e) { return e.stderr.trim(); } throw new Error(`accepté : ${a}`); };
  await essai('A5 : l’outil ouvre avec le code affiché par l’app', async () => {
    if (!refus(['lister']).includes('babel ouvrir')) throw new Error('fermé : message');
    await pc.aller('appareils'); await q.getByRole('button', { name: 'Ajouter un appareil' }).click(); const code = await q.locator('.code-montre').innerText();
    const o = spawn(outil, ['ouvrir', SECRET, '--nom', 'Essai'], { env: { ...process.env, BABEL_CLI_DONNEES: chez } }); let dit = ''; o.stderr.on('data', (x) => { dit += x; }); o.stdin.end(`${code}\n`); const fin = new Promise((ok) => o.once('exit', ok));
    const ici = (await q.locator('.confirmer .chiffres').innerText({ timeout: 30_000 })).trim(); if (!dit.includes(ici)) throw new Error(`${ici} absent de : ${dit}`); await q.getByRole('button', { name: 'Accepter' }).click(); if (await fin) throw new Error(dit);
  });
  await essai('A5 : chercher, lire, ajouter ; l’app ouvre la fiche ajoutée', async () => {
    const t = Date.now(), l = JSON.parse(babel(['lister', '--json'])), ms = Date.now() - t; if (l.length < total) throw new Error(`${l.length} fiches`);
    if (!babel(['chercher', 'zibeline', 'SECRETE']).includes('zibeline-secrete')) throw new Error('introuvable'); if (!babel(['lire', 'Zibeline secrète']).includes('Première version.')) throw new Error('texte');
    writeFileSync(join(sortie, 'note.md'), 'Du texte, et un [lien](../zibeline-secrete/README.md).\n'); writeFileSync(join(sortie, 'joint.txt'), 'octets');
    const ou = babel(['ajouter', '--rayon', 'notes/terminal', '--titre', 'Écrite "à la main" : #1', '--resume', 'Depuis un terminal.', '--texte', join(sortie, 'note.md'), '--etiquettes', 'essai, clé: x', '--fichier', join(sortie, 'joint.txt')]); if (ou !== 'notes/terminal/ecrite-a-la-main-1') throw new Error(ou);
    await pc.aller(''); await q.reload(); await q.locator('.carte').first().waitFor(); await pc.aller('fiche/ecrite-a-la-main-1'); await q.getByRole('heading', { level: 1, name: 'Écrite "à la main" : #1' }).waitFor(); await q.locator('.guide a', { hasText: 'lien' }).waitFor(); await q.getByText('joint.txt').first().waitFor();
    await pc.aller('modifier/ecrite-a-la-main-1'); await q.locator('textarea').fill('Reprise dans l’app.'); await q.getByRole('button', { name: 'Publier les modifications' }).click(); await q.locator('.fiche-texte', { hasText: 'Reprise dans l’app.' }).waitFor();
    if (!babel(['lire', 'ecrite-a-la-main-1']).includes('Reprise dans l’app.')) throw new Error('modification absente'); return `liste en ${ms} ms`;
  });
  await essai('A5 : vérifier, puis tout exporter en clair, aux mêmes octets', async () => {
    if (!babel(['verifier']).includes('intactes')) throw new Error('vérifier'); const d = babel(['exporter', sortie]), h = (o) => createHash('sha256').update(o).digest('hex'); let n = 0;
    for (const e of catalogue.entrees) for (const f of [...e.images.map((i) => `images/${i.nom}`), ...e.fichiers.map((x) => `fichiers/${x.nom}`)]) { const b = Buffer.from(JSON.parse(gh(`repos/${CLAIR}/contents/${`${e.categorie}/${e.id}/${f}`.split('/').map(encodeURIComponent).join('/')}`)).content, 'base64'); if (h(readFileSync(join(d, e.categorie, e.id, f))) !== h(b)) throw new Error(`${e.id}/${f}`); n++; }
    const x = join(d, imagee.categorie, imagee.id, 'index.html'); if (!readFileSync(x, 'utf8').includes('<img')) throw new Error('page sans image');
    const page = await q.context().newPage().catch(() => null); if (page) await page.close(); return `${n} fichiers comparés`;
  });
  await essai('A5 : une copie dans un dossier se lit avec les huit mots, sans rien garder', () => {
    const c = join(pc.donnees, 'archive/copies'), copies = existsSync(c) ? c : readdirSync(pc.donnees, { recursive: true }).map((x) => join(pc.donnees, x)).find((x) => x.endsWith('copies')), une = join(copies, readdirSync(copies)[0]), vide = join(sortie, 'rien');
    if (!babel(['--copie', une, 'lire', 'zibeline-secrete'], { BABEL_PHRASE: mots.join(' '), BABEL_CLI_DONNEES: vide }).includes('Première version.')) throw new Error('illisible');
    if (existsSync(vide)) throw new Error('des données restent'); return refus(['--copie', une, 'lister'], { BABEL_PHRASE: [...mots.slice(1), mots[0]].join(' ') });
  });
  await essai('A5 : fermer oublie la clé', () => { babel(['fermer']); return refus(['lister']); });
  rmSync(sortie, { recursive: true, force: true }); rmSync(chez, { recursive: true, force: true });
  await essai('journal : rien des fiches', async () => { const j = await q.evaluate(() => localStorage.getItem('babel.journal') ?? ''); for (const m of ['ibeline', ...mots.filter((x) => x.length > 5)]) if (j.includes(m)) throw new Error(m); });
} catch (e) { dire(false, 'essai interrompu', e.message); } finally {
  await pc.finir().catch(() => {}); await autre.finir().catch(() => {});
  for (const n of recus) rmSync(telechargement(n), { force: true });
}
console.log(bilan.rates ? `\n${bilan.rates} point(s) à corriger.` : '\nTout est bon.');
process.exitCode = bilan.rates ? 1 : 0;
