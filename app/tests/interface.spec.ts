import { expect, test, type Page } from '@playwright/test';

const ouvrir = async (p: Page, chemin = '', scenario = '') => { await p.goto(`/${scenario ? `?scenario=${scenario}` : ''}#/${chemin}`); await p.locator('main').waitFor(); };
const journal = (p: Page) => p.evaluate(() => (window as any).__pont.journal as string[]);
const lire = (p: Page, chemin: string) => p.evaluate((c) => (window as any).__pont.faux.lire(c) as string | undefined, chemin);
const coller = (p: Page, largeur = 2600) => p.evaluate(async (l) => {
  const c = document.createElement('canvas'); c.width = l; c.height = 900; const x = c.getContext('2d')!; x.fillStyle = '#c33'; x.fillRect(0, 0, l, 900);
  const b = await new Promise<Blob>((ok) => c.toBlob((y) => ok(y!), 'image/png')); const d = new DataTransfer(); d.items.add(new File([b], 'image.png', { type: 'image/png' }));
  document.querySelector('textarea')!.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true, cancelable: true }));
}, largeur);

test('C : l’accueil montre des cartes par catégorie, toutes atteignables au clavier', async ({ page }) => {
  await ouvrir(page);
  await expect(page.getByRole('heading', { name: 'Mes outils' })).toBeVisible();
  const carte = page.locator('.carte', { hasText: 'Veilleuse' });
  await expect(carte).toContainText('Adoucir l’écran du PC le soir');
  await carte.focus(); await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1, name: 'Veilleuse' })).toBeVisible();
});

test('C1 : recherche depuis n’importe quelle page, sans accent, avec une faute, et Entrée ouvre le premier résultat', async ({ page }) => {
  await ouvrir(page, 'reglages');
  await page.keyboard.press('/');
  await page.keyboard.type('veileuse');
  await expect(page.locator('.carte')).toHaveCount(1);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1, name: 'Veilleuse' })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('searchbox')).toHaveValue('veileuse');
});

test('C2 : 500 fiches restent fluides', async ({ page }) => {
  await ouvrir(page, 'recherche', 'cinqcents');
  await expect(page.getByText('502 fiches')).toBeVisible();
  // Seul ce qui est à l'écran, ou juste autour, existe dans la page.
  expect(await page.locator('.carte').count()).toBeLessThanOrEqual(180);
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight));
  await expect(page.locator('.cartes').last().locator('.carte').last()).toBeVisible();
  await page.evaluate(() => scrollTo(0, 0));
  await expect(page.locator('.cartes').last().locator('.carte')).toHaveCount(0);
  const ms = await page.evaluate(async () => {
    const i = document.querySelector('input[type=search]') as HTMLInputElement, t = performance.now();
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(i, 'routeur'); i.dispatchEvent(new Event('input', { bubbles: true }));
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))); return performance.now() - t;
  });
  console.log(`recherche dans 500 fiches : ${Math.round(ms)} ms`);
  expect(ms).toBeLessThan(400);
});

test('C3 : galerie, agrandissement et flèches', async ({ page }) => {
  await ouvrir(page, 'fiche/support-routeur');
  await page.locator('.grande').click();
  const d = page.getByRole('dialog', { name: 'Capture en plein écran' });
  await expect(d).toContainText('1 sur 2');
  await page.keyboard.press('ArrowRight'); await expect(d).toContainText('2 sur 2');
  await page.keyboard.press('Escape'); await expect(d).toBeHidden();
  await page.locator('.image-guide').first().click(); await expect(d).toBeVisible();
});

test('Un outil GitHub affiche le README de son dépôt, avec ses images et sans aucun script', async ({ page }) => {
  await ouvrir(page, 'fiche/veilleuse');
  await expect(page.locator('.readme')).toContainText('L’écran suit le soleil, sans réglage.');
  await expect(page.locator('.bande button')).toHaveCount(2);
  await expect(page.locator('.legende')).toHaveText("L’écran le soir");
  expect(await page.locator('.readme img').first().evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0);
  expect(await page.evaluate(() => (window as any).__pirate)).toBeUndefined();
  await page.locator('.readme').getByRole('link', { name: 'la suite' }).click();
  await expect.poll(() => journal(page)).toContain('ouvrir https://github.com/camille/veilleuse/blob/HEAD/docs/SUITE.md');
});

test('D : téléchargement avec progression, annulation, puis réussite', async ({ page }) => {
  await ouvrir(page, 'fiche/veilleuse');
  await expect(page.locator('.obtenir')).toContainText('12 Mo');
  await page.getByRole('button', { name: 'Télécharger Veilleuse-Setup.exe' }).click();
  await page.getByRole('button', { name: 'Annuler le téléchargement' }).click();
  await expect(page.locator('.avis')).toContainText('annulé');
  await page.getByRole('button', { name: 'Télécharger Veilleuse-Setup.exe' }).click();
  await expect(page.locator('.avis', { hasText: 'est dans Téléchargements' })).toBeVisible();
  await page.getByRole('button', { name: 'Montrer' }).click();
  expect(await journal(page)).toContain('montrer C:\\Téléchargements\\Veilleuse-Setup.exe');
});

for (const [s, texte] of [['jeton', 'Le jeton GitHub a expiré'], ['limite', 'GitHub limite le nombre de demandes']] as const)
  test(`D4 : panne « ${s} » expliquée`, async ({ page }) => { await ouvrir(page, '', s); await expect(page.getByRole('alert')).toContainText(texte); await expect(page.getByRole('button', { name: 'Changer de compte ou de dépôt' })).toBeVisible(); });

test('D1 : hors ligne, l’archive en cache reste consultable et l’app le dit', async ({ page }) => {
  await ouvrir(page, 'fiche/support-routeur', 'horsligne');
  await expect(page.locator('.bandeau')).toContainText('Hors ligne');
  await expect(page.locator('.guide')).toContainText('box');
});

test('E1 : une fiche GitHub se crée avec la seule adresse', async ({ page }) => {
  await ouvrir(page, 'nouveau');
  await page.getByLabel('Adresse du dépôt').fill('https://github.com/exemple/outil/tree/main');
  await page.getByRole('button', { name: 'Remplir la fiche' }).click();
  await expect(page.getByLabel('Nom', { exact: true })).toHaveValue('Outil pratique');
  await page.getByRole('button', { name: 'Publier la fiche' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Outil pratique' })).toBeVisible();
  const t = await lire(page, 'logiciels/outil-pratique/README.md');
  expect(t).toContain('depot: exemple/outil'); expect(t).toContain('licence: MIT');
  expect(await lire(page, 'README.md')).toContain('Outil pratique');
  expect(await page.evaluate(() => (window as any).__pont.faux.messages.length)).toBe(2);
});

test('E2 : capture collée, réduite, à relire avant de publier', async ({ page }) => {
  await ouvrir(page, 'nouveau');
  await page.getByText('Juste du texte').click();
  await page.getByLabel('Nom', { exact: true }).fill('Régler l’écran');
  await page.getByLabel('Résumé en une phrase').fill('Deux gestes.');
  await page.locator('textarea').fill('Avant');
  await coller(page);
  await expect(page.locator('textarea')).toHaveValue(/!\[\]\(images\/01-capture\.webp\)/);
  await expect(page.getByRole('button', { name: 'Publier la fiche' })).toBeDisabled();
  expect(await page.locator('.captures img').evaluate((i: HTMLImageElement) => i.naturalWidth)).toBe(1920);
  await page.getByLabel('Légende de 01-capture.webp').fill('Le menu');
  await expect(page.locator('textarea')).toHaveValue(/!\[Le menu\]/);
  await page.getByRole('button', { name: 'En couverture' }).click();
  await expect(page.locator('textarea')).toHaveValue(/images\/00-couverture\.webp/);
  await page.getByLabel(/J'ai relu les captures/).check();
  await page.getByRole('button', { name: 'Publier la fiche' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Régler l’écran' })).toBeVisible();
  expect(await page.evaluate(() => [...(window as any).__pont.faux.fichiers.keys()].filter((c: string) => c.includes('regler-l-ecran')))).toEqual(['procedures/regler-l-ecran/README.md', 'procedures/regler-l-ecran/images/00-couverture.webp']);
});

test('E4 : le brouillon survit à une fermeture', async ({ page }) => {
  await ouvrir(page, 'nouveau');
  await page.getByText('Juste du texte').click();
  await page.getByLabel('Nom', { exact: true }).fill('Pas fini');
  await page.waitForTimeout(1000);
  await page.reload();
  await page.getByRole('button', { name: 'Reprendre le brouillon' }).click();
  await expect(page.getByLabel('Nom', { exact: true })).toHaveValue('Pas fini');
});

test('E5 : modification faite ailleurs, les deux versions sont montrées et rien n’est écrasé', async ({ page }) => {
  await ouvrir(page, 'modifier/7-zip');
  await page.getByLabel('Résumé en une phrase').fill('Ma version.');
  await page.evaluate(async () => { const f = (window as any).__pont.faux; await f.ailleurs({ 'logiciels/7-zip/README.md': f.lire('logiciels/7-zip/README.md').replace(/resume: .*/, 'resume: La leur.') }); });
  await page.getByRole('button', { name: 'Publier les modifications' }).click();
  await expect(page.locator('.conflit')).toContainText('Ma version.'); await expect(page.locator('.conflit')).toContainText('La leur.');
  expect(await lire(page, 'logiciels/7-zip/README.md')).toContain('La leur.');
  await page.getByRole('button', { name: 'Publier la mienne' }).click();
  await expect(page.locator('.fiche-resume')).toHaveText('Ma version.');
});

test('Page ajoutée sur GitHub : elle apparaît, et une page en erreur est signalée', async ({ page }) => {
  await ouvrir(page);
  await page.evaluate(async () => { const f = (window as any).__pont.faux; const t = f.lire('logiciels/7-zip/README.md'); await f.ailleurs({ 'procedures/a-la-main/README.md': '---\ntitre: Écrite à la main\nresume: Sur le site.\nsource:\n  type: aucune\n---\n\nBonjour.\n', 'scripts/casse/README.md': 'rien', 'logiciels/7-zip/README.md': t.replace(/titre: .*/, 'titre: 7-Zip bis') }); });
  await page.evaluate(() => { location.hash = '#/reglages'; }); await page.getByRole('button', { name: 'Actualiser' }).click();
  await page.getByRole('link', { name: 'Babel', exact: true }).click();
  await expect(page.locator('.carte', { hasText: '7-Zip bis' })).toBeVisible();
  await expect(page.locator('.carte', { hasText: 'Écrite à la main' })).toHaveCount(1);
  await expect(page.locator('.bandeau')).toContainText('scripts/casse/README.md');
});

test('Rayon à remplir : l’accueil le propose, la fiche est prête à écrire et complète sans image', async ({ page }) => {
  await ouvrir(page, '');
  await page.locator('.a-remplir').getByRole('link', { name: /Listes/ }).click();
  await expect(page.getByLabel(/^Catégorie/)).toHaveValue('listes');
  await expect(page.getByRole('radio', { name: 'Juste du texte' })).toBeChecked();
  await page.getByLabel('Nom', { exact: true }).fill('Mots à retenir');
  await page.getByLabel('Résumé en une phrase').fill('Des mots rares à replacer.');
  await page.getByLabel('Texte du guide').fill('- un\n- deux');
  await page.getByRole('button', { name: 'Publier la fiche' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Mots à retenir' })).toBeVisible();
  await expect(page.locator('main')).not.toContainText('À compléter');
  await page.getByRole('link', { name: 'Babel', exact: true }).click();
  await expect(page.getByRole('navigation', { name: 'Rayons' }).getByRole('link', { name: /Listes/ })).toBeVisible();
  await expect(page.locator('.a-remplir').getByRole('link', { name: /Listes/ })).toHaveCount(0);
});

test('Nouvelle catégorie depuis l’app : proposée, enregistrée, visible partout', async ({ page }) => {
  await ouvrir(page, 'nouveau');
  await page.getByText('Juste du texte').click();
  await page.getByLabel('Nom', { exact: true }).fill('Doom');
  await page.getByLabel('Résumé en une phrase').fill('Y rejouer proprement.');
  await page.getByLabel(/^Catégorie/).selectOption('+');
  await expect(page.getByRole('button', { name: 'Publier la fiche' })).toBeDisabled();
  await page.getByLabel('Nom de la catégorie').fill('Jeux vidéo');
  await page.getByLabel(/Ce qu'elle contient/).fill('À finir un jour');
  await page.getByRole('button', { name: 'Publier la fiche' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Doom' })).toBeVisible();
  expect(await lire(page, 'categories.yaml')).toContain('Jeux vidéo');
  await page.getByRole('link', { name: 'Babel', exact: true }).click();
  await page.getByRole('navigation', { name: 'Rayons' }).getByRole('link', { name: /Jeux vidéo/ }).click();
  await expect(page.locator('main')).toContainText('À finir un jour');
  await expect(page.locator('.carte')).toHaveCount(1);
  await expect(page.locator('.entree .vignette')).toHaveAttribute('src', /jeux/);
});

test('Modèle 3D : il s’affiche, se tourne, et les deux formats se lisent', async ({ page }) => {
  await ouvrir(page, 'fiche/support-telephone');
  await page.getByRole('button', { name: 'Voir en 3D' }).click();
  const barre = page.locator('.plein-barre'), toile = page.locator('.modele canvas');
  await expect(barre).toContainText(/\d+(,\d)? × \d+(,\d)? × \d+(,\d)? mm/);
  const taille = await barre.locator('p').innerText(), avant = await toile.screenshot();
  const b = (await toile.boundingBox())!;
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down(); await page.mouse.move(b.x + b.width / 2 + 200, b.y + b.height / 2 + 40, { steps: 5 }); await page.mouse.up();
  await page.waitForTimeout(150);
  expect((await toile.screenshot()).equals(avant)).toBe(false);
  await barre.getByRole('combobox').selectOption('1');
  await expect(barre.locator('p')).toHaveText(taille);
  await page.keyboard.press('Escape');
  await expect(page.locator('.modele')).toHaveCount(0);
});

test('E6 : un jeton dans le texte bloque la publication', async ({ page }) => {
  await ouvrir(page, 'modifier/7-zip');
  await page.locator('textarea').fill(`Clé : ghp_${'a1B2'.repeat(9)}`);
  await page.getByRole('button', { name: 'Publier les modifications' }).click();
  await expect(page.locator('.problemes .erreur')).toBeVisible();
  expect(await lire(page, 'logiciels/7-zip/README.md')).not.toContain('ghp_');
});

test('E8 : supprimer demande le nom exact', async ({ page }) => {
  await ouvrir(page, 'fiche/vase-torsade');
  const nom = await page.locator('h1').innerText();
  await page.getByText('Archiver ou supprimer').click();
  await page.getByRole('button', { name: 'Supprimer définitivement…' }).click();
  const b = page.getByRole('button', { name: 'Supprimer définitivement', exact: true });
  await page.getByLabel(/recopier/).fill('vase'); await expect(b).toBeDisabled();
  await page.getByLabel(/recopier/).fill(nom); await b.click();
  await expect(page.locator('.avis')).toContainText('est supprimée');
  await expect(page.locator('.carte', { hasText: nom })).toHaveCount(0);
});

test('E9 : un gros fichier part dans une Release, puis disparaît avec elle', async ({ page }) => {
  await ouvrir(page, 'nouveau');
  await page.getByText('Mes fichiers').click();
  await page.getByLabel('Nom', { exact: true }).fill('Gros outil');
  await page.getByLabel('Résumé en une phrase').fill('Un essai.');
  await page.getByRole('button', { name: 'Ajouter des fichiers' }).click();
  await expect(page.locator('.fichiers')).toContainText('envoyé à la publication');
  await page.getByRole('button', { name: 'Publier la fiche' }).click();
  await expect(page.getByRole('button', { name: 'Télécharger gros-outil.zip' })).toBeEnabled();
  await expect(page.getByRole('button', { name: 'Télécharger petit.txt' })).toBeEnabled();
  await page.getByRole('link', { name: 'Modifier' }).click();
  await page.locator('.fichiers li', { hasText: 'gros-outil' }).getByRole('button', { name: 'Retirer' }).click();
  await page.getByRole('button', { name: 'Publier les modifications' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Gros outil' })).toBeVisible();
  await expect.poll(() => page.evaluate(() => (window as any).__pont.faux.releases.length)).toBe(0);
});

test('Partager : PDF et ZIP portent la page entière', async ({ page }) => {
  await ouvrir(page, 'fiche/veilleuse');
  await expect(page.locator('.readme')).toBeVisible();
  await page.getByRole('button', { name: 'Partager' }).click();
  await page.getByRole('button', { name: 'Enregistrer en PDF' }).click();
  await expect(page.locator('.avis')).toContainText('PDF enregistré');
  expect(await page.evaluate(() => (window as any).__impression)).toContain('sans réglage');
  await page.getByRole('button', { name: 'Partager' }).click();
  await page.getByRole('button', { name: 'Enregistrer en ZIP' }).click();
  await expect(page.locator('.avis', { hasText: 'ZIP enregistré' })).toBeVisible();
  const p = await page.evaluate(() => (window as any).__page as string);
  expect(p).toContain('src="images/readme-1.webp"'); expect(p).toContain('href="fichiers/Veilleuse-Setup.exe"'); expect(p).not.toContain('<script'); expect(p).not.toContain('onerror');
});

test('Partager : rien n’est public sans confirmation, et le lien se retire', async ({ page }) => {
  await ouvrir(page, 'fiche/support-routeur');
  await page.getByRole('button', { name: 'Partager' }).click();
  await page.getByRole('button', { name: 'Créer un lien…' }).click();
  await expect(page.locator('.confirmer')).toContainText('support-routeur.scad');
  expect((await journal(page)).some((l) => l.startsWith('depot public') || l.startsWith('copier'))).toBe(false);
  await page.getByRole('button', { name: 'Rendre publique' }).click();
  await expect(page.locator('.lien-public')).toContainText('https://github.com/camille/babel-partage/tree/main/support-routeur');
  const pub = await page.evaluate(() => (window as any).__publique.lire('support-routeur/README.md') as string);
  expect(pub).toContain('releases/download/support-routeur/'); expect(pub).not.toContain('partage: prive');
  await page.getByRole('button', { name: 'Retirer le lien' }).click();
  await expect(page.getByRole('button', { name: 'Créer un lien…' })).toBeVisible();
  expect(await page.evaluate(() => (window as any).__publique.lire('support-routeur/README.md'))).toBeUndefined();
});

test('Un parcours est une fiche comme les autres : aucun bouton à part, trouvé dans son rayon, par la recherche et par étiquette', async ({ page }) => {
  await ouvrir(page);
  await expect(page.locator('.accueil-tete a')).toHaveCount(0);
  await expect(page.locator('section', { has: page.getByRole('heading', { name: 'Procédures' }) }).locator('.carte', { hasText: 'PC neuf' })).toBeVisible();
  await page.getByRole('searchbox').fill('pc neuf'); await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1, name: 'PC neuf' })).toBeVisible();
  await page.locator('.entree .etiquettes a').first().click();
  await expect(page.locator('.carte', { hasText: 'PC neuf' })).toBeVisible();
});

test('Parcours : logiciels déjà installés repérés, cases gardées', async ({ page }) => {
  await ouvrir(page, 'parcours/pc-neuf');
  await expect(page.locator('.etapes li li', { hasText: '7-Zip' })).toContainText('Déjà installé');
  await page.getByRole('checkbox', { name: /Veilleuse/ }).check();
  await page.reload();
  await expect(page.getByRole('checkbox', { name: /Veilleuse/ })).toBeChecked();
});

test('Une autre personne crée son propre Babel', async ({ page }) => {
  await ouvrir(page, '', 'nouveau');
  await page.getByLabel('Jeton').fill('github_pat_essai');
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await expect(page.getByRole('heading', { name: 'Créer mon Babel' })).toBeVisible();
  await expect(page.locator('main')).toContainText('alice/babel');
  await page.getByRole('button', { name: 'Créer mon Babel' }).click();
  await expect(page.getByRole('button', { name: /Créer le dépôt privé/ })).toBeVisible();
});

test('Aucun écran ne déborde en fenêtre étroite', async ({ page }) => {
  await page.setViewportSize({ width: 420, height: 700 });
  for (const c of ['', 'recherche', 'fiche/veilleuse', 'fiche/support-routeur', 'parcours/pc-neuf', 'nouveau', 'reglages']) {
    await ouvrir(page, c); await page.waitForTimeout(300);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), c).toBeLessThanOrEqual(0);
  }
});

test('Téléphone : aucun écran ne déborde, rien ne s’installe ni ne se partage', async ({ page }) => {
  await page.setViewportSize({ width: 384, height: 780 });
  const aller = async (c: string) => { await page.goto(`/?telephone#/${c}`); await page.reload(); await page.locator('main h1').first().waitFor(); };
  for (const c of ['', 'recherche', 'fiche/7-zip', 'fiche/veilleuse', 'fiche/support-telephone', 'parcours/pc-neuf', 'reglages', 'nouveau', 'modifier/7-zip']) {
    await aller(c); await page.waitForTimeout(250);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), c).toBeLessThanOrEqual(0);
    await expect(page.getByRole('button', { name: /^(Installer|Partager|Vérifier à nouveau|Faire une copie|Choisir parmi)/ })).toHaveCount(0);
  }
  expect((await journal(page)).some((l) => l.startsWith('winget'))).toBe(false);
});

test('Téléphone : modifier une fiche avec les boutons de mise en forme', async ({ page }) => {
  await page.setViewportSize({ width: 384, height: 780 });
  await page.goto('/?telephone#/fiche/detartrer-cafetiere'); await page.locator('main h1').first().waitFor();
  await page.getByRole('link', { name: 'Modifier' }).click();
  const zone = page.getByLabel('Texte du guide');
  await zone.fill('Avant\nouvrir\nfermer\nimportant');
  const curseur = (a: number, b = a) => zone.evaluate((z: HTMLTextAreaElement, [x, y]) => { z.focus(); z.setSelectionRange(x!, y!); }, [a, b]);
  await curseur(2); await page.getByRole('button', { name: 'Titre', exact: true }).click();
  await expect(zone).toHaveValue('## Avant\nouvrir\nfermer\nimportant');
  await curseur(10, 20); await page.getByRole('button', { name: 'Étape', exact: true }).click();
  await expect(zone).toHaveValue('## Avant\n1. ouvrir\n2. fermer\nimportant');
  await curseur(29); await page.getByRole('button', { name: 'Étape', exact: true }).click();
  await expect(zone).toHaveValue('## Avant\n1. ouvrir\n2. fermer\n3. important');
  await curseur(32, 41); await page.getByRole('button', { name: 'Gras', exact: true }).click();
  await expect(zone).toHaveValue('## Avant\n1. ouvrir\n2. fermer\n3. **important**');
  await page.getByRole('button', { name: 'Publier les modifications' }).click();
  await expect(page.locator('.guide strong')).toHaveText('important');
  expect(await lire(page, 'procedures/detartrer-cafetiere/README.md')).toContain('3. **important**');
});

test('Revenir sur l’app montre ce qui a changé ailleurs', async ({ page }) => {
  await page.clock.install(); await ouvrir(page);
  await page.evaluate(() => (window as any).__pont.faux.ailleurs({ 'notes/ecrite-ailleurs/README.md': '---\ntitre: Écrite ailleurs\nresume: Depuis un autre appareil.\nsource: { type: aucune }\n---\n\nBonjour.\n' }));
  await page.clock.fastForward(20_000);
  await page.evaluate(() => dispatchEvent(new Event('focus')));
  await expect(page.locator('.carte', { hasText: 'Écrite ailleurs' })).toBeVisible();
});

test('Revenir sur l’app pendant qu’on écrit : la saisie reste, et le conflit est vu', async ({ page }) => {
  await page.clock.install(); await ouvrir(page, 'modifier/detartrer-cafetiere');
  const zone = page.getByLabel('Texte du guide'); await zone.fill('Ma version');
  await page.evaluate(() => { const f = (window as any).__pont.faux, c = 'procedures/detartrer-cafetiere/README.md'; return f.ailleurs({ [c]: f.lire(c) + '\nAjout venu d’ailleurs\n' }); });
  await page.clock.fastForward(20_000);
  await page.evaluate(() => dispatchEvent(new Event('focus'))); await page.clock.fastForward(2000); await page.waitForTimeout(500);
  await expect(zone).toHaveValue('Ma version');
  await page.getByRole('button', { name: 'Publier les modifications' }).click();
  await expect(page.locator('.conflit')).toBeVisible();
  expect(await lire(page, 'procedures/detartrer-cafetiere/README.md')).toContain('Ajout venu d’ailleurs');
});

test('Sombre dès la première ouverture, même sur un système clair ; le choix se garde', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await ouvrir(page, 'reglages');
  await expect(page.locator('body')).toHaveCSS('color-scheme', 'dark');
  await page.getByRole('button', { name: 'Claire' }).click(); await page.reload();
  await expect(page.locator('body')).toHaveCSS('color-scheme', 'light');
});

test('Décor : choisi d’après le sujet, puis à la main, et écrit dans la fiche', async ({ page }) => {
  await ouvrir(page, 'nouveau');
  const haut = page.locator('.entree .vignette');
  await page.getByLabel(/^Nom/).fill('Mon serveur');
  await page.getByLabel(/^Étiquettes/).fill('réseau, vpn');
  await expect(haut).toHaveAttribute('src', /reseau/);
  await page.getByText('Plus de détails').click();
  await expect(page.locator('.salles label')).toHaveCount(51);
  await page.getByRole('radio', { name: 'Sous-marin' }).check({ force: true });
  await expect(haut).toHaveAttribute('src', /ocean/);
  await page.getByRole('radio', { name: 'Automatique' }).check({ force: true });
  await expect(haut).toHaveAttribute('src', /reseau/);
});

const couleur = (p: Page, sel: string) => p.locator(sel).evaluate(async (e) => { // une couleur moyenne, pour savoir si l'image a vraiment changé
  const u = getComputedStyle(e).backgroundImage.slice(5, -2), i = new Image(); i.src = u; await i.decode(); const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const x = c.getContext('2d')!; x.drawImage(i, 0, 0);
  const d = x.getImageData(488, 0, 280, 232).data; let s = [0, 0, 0]; for (let k = 0; k < d.length; k += 4) s = s.map((v, j) => v + d[k + j]!); return s.map((v) => Math.round(v / (d.length / 4))).join();
});

test('Tour : Spirale par défaut, quinze styles et leurs chromas, gardés après rechargement', async ({ page }) => {
  await ouvrir(page);
  const tete = page.locator('.accueil-tete');
  await expect(tete).toHaveCSS('background-image', /spirale/);
  await page.evaluate(() => { localStorage.setItem('babel.heure', 'nuit'); }); await page.reload();
  await expect(tete).toHaveCSS('background-image', /spirale-nuit/);
  const azur = await couleur(page, '.accueil-tete');
  await page.getByRole('link', { name: 'Réglages', exact: true }).click();
  await expect(page.locator('.styles label')).toHaveCount(15); await expect(page.locator('.chromas label')).toHaveCount(4);
  await expect(page.getByRole('radio', { name: 'La Spirale' })).toBeChecked(); await expect(page.getByRole('radio', { name: 'Azur' })).toBeChecked();
  await page.getByRole('radio', { name: 'Rubis' }).check({ force: true });
  await ouvrir(page);
  await expect(tete).toHaveCSS('background-image', /blob:/);
  expect(await couleur(page, '.accueil-tete')).not.toBe(azur);
  await ouvrir(page, 'reglages');
  await page.getByRole('radio', { name: 'Le Château' }).check({ force: true });
  await expect(page.locator('.chromas label')).toHaveCount(5);
  await page.getByRole('radio', { name: 'Braise' }).check({ force: true });
  await ouvrir(page);
  await expect(tete).toHaveCSS('background-image', /pierre-braise-nuit/);
  // le choix fait avant la 0.4.0 est gardé, une valeur inconnue ramène la Spirale
  for (const [avant, apres] of [['cerisier', /pierre-cerisier/], ['inconnue', /spirale/], ['spirale/inconnu', /spirale/], ['constructor/x', /spirale/]] as const) {
    await page.evaluate((t) => localStorage.setItem('babel.tour', t), avant); await page.reload();
    await expect(tete).toHaveCSS('background-image', apres);
  }
});

test('Une page ouverte par un lien commence en haut, Retour ramène où l’on était', async ({ page }) => {
  await ouvrir(page, 'reglages'); const haut = () => page.evaluate(() => Math.round(scrollY));
  await page.evaluate(() => scrollTo(0, 500)); expect(await haut()).toBe(500);
  await page.locator('.marque').evaluate((e: HTMLElement) => e.click()); await page.locator('.accueil-tete').waitFor(); expect(await haut()).toBe(0);
  await page.goBack(); await page.locator('.styles').waitFor(); await expect.poll(haut).toBe(500);
});

test('Heure du décor : suit la journée toute seule, même app ouverte, ou reste fixe', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-12-30T08:59:30') });
  await ouvrir(page);
  const tete = page.locator('.accueil-tete');
  await expect(tete).toHaveCSS('background-image', /spirale-aube/);
  await page.clock.runFor(61_000);
  await expect(tete).toHaveCSS('background-image', /spirale-jour/);
  await page.clock.fastForward('09:00:00');
  await expect(tete).toHaveCSS('background-image', /spirale-soir/);
  await page.clock.fastForward('03:00:00');
  await expect(tete).toHaveCSS('background-image', /spirale-nuit/);
  await page.getByRole('link', { name: 'Réglages', exact: true }).click();
  await expect(page.getByRole('button', { name: "Selon l'heure" })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Jour', exact: true }).click();
  await ouvrir(page); await page.reload();
  await expect(tete).toHaveCSS('background-image', /spirale-jour/);
});

test('Chromas : chaque combinaison donne une image lisible', async ({ page }) => {
  await ouvrir(page, 'reglages'); let vues = 0;
  for (const heure of ['Aube', 'Jour', 'Soir', 'Nuit']) { await page.getByRole('button', { name: heure, exact: true }).click();
    for (const style of await page.locator('.styles label').all()) { await style.click();
      vues += await page.locator('.chromas').evaluate(async (e) => { const l = [...e.querySelectorAll('img')]; while (l.some((i) => !i.src)) await new Promise((r) => setTimeout(r, 10)); await Promise.all(l.map((i) => i.decode())); return new Set(l.map((i) => i.src)).size; }); } }
  expect(vues).toBe(61 * 4);
});

test('Mise à jour : un point discret, les nouveautés, et rien sans un clic', async ({ page }) => {
  await ouvrir(page, '', 'maj');
  const lien = page.locator('.barre').getByRole('link', { name: /Réglages/ });
  await expect(lien.getByRole('img', { name: 'Babel 99.0.0 est disponible' })).toBeVisible();
  expect((await journal(page)).filter((x) => x.startsWith('maj'))).toEqual(['maj chercher']);
  await lien.click();
  await expect(page.getByRole('heading', { name: 'Babel 99.0.0 est disponible' })).toBeVisible();
  await expect(page.locator('.nouveautes strong')).toHaveText('première');
  // Une saisie en cours est enregistrée avant que l'app se ferme.
  await page.getByRole('button', { name: 'Mettre à jour' }).click();
  await expect(page.getByText('Installation…')).toBeVisible();
  expect((await journal(page)).filter((x) => x.startsWith('maj'))).toEqual(['maj chercher', 'maj telecharger', 'maj installer']);
  // Une seule vérification par jour, même après un redémarrage ; le point reste.
  await page.reload(); await expect(lien.getByRole('img')).toBeVisible();
  expect((await journal(page)).filter((x) => x.startsWith('maj'))).toEqual([]);
});

test('Mise à jour refusée ou en attente d’autorisation : expliquée, et la vérification se coupe', async ({ page }) => {
  await ouvrir(page, 'reglages', 'maj-refusee');
  await page.getByRole('button', { name: 'Mettre à jour' }).click();
  await expect(page.getByRole('alert')).toContainText('la version actuelle reste en place');
  expect(await journal(page)).not.toContain('maj installer');
  await page.evaluate(() => localStorage.removeItem('babel.maj'));
  await page.goto('/?scenario=maj-autorisation#/reglages');
  await page.getByRole('button', { name: 'Mettre à jour' }).click();
  await expect(page.getByRole('alert')).toContainText('Autoriser Babel');
  await page.getByRole('button', { name: 'Mettre à jour' }).click();
  await expect(page.getByText('Installation…')).toBeVisible();
  expect((await journal(page)).filter((x) => x === 'maj telecharger')).toHaveLength(1);
  await page.goto('/?scenario=maj#/reglages');
  await page.getByRole('checkbox', { name: /Vérifier une fois par jour/ }).uncheck();
  await page.reload(); await page.getByRole('heading', { name: 'Mises à jour' }).waitFor();
  expect((await journal(page)).filter((x) => x.startsWith('maj'))).toEqual([]);
  await expect(page.locator('.barre').getByRole('link', { name: /Réglages/ }).getByRole('img')).toHaveCount(0);
});

test('P2 : droits en trop signalés, fin du jeton annoncée quatorze jours avant, jeton limité proposé en premier', async ({ page }) => {
  await ouvrir(page, 'reglages', 'large');
  const acces = page.locator('section', { has: page.getByRole('heading', { name: 'Accès à GitHub' }) });
  await expect(acces.getByRole('listitem')).toHaveCount(3);
  await expect(acces).toContainText('tous les dépôts du compte');
  await acces.getByRole('button', { name: 'Passer à un jeton limité' }).click();
  await expect(page.getByRole('heading', { level: 2 }).first()).toHaveText('Se connecter avec un jeton limité');
  await expect(page.getByRole('heading', { level: 2 }).nth(1)).toHaveText('Ou reprendre la session de ce PC');
  await ouvrir(page, '', 'expire');
  await expect(page.locator('.bandeau')).toContainText('Le jeton GitHub est valable jusqu');
});

test('G29 : après un usage réel, le journal ne contient rien des fiches', async ({ page }) => {
  await ouvrir(page);
  await page.getByRole('searchbox').fill('cafetière'); await page.locator('.carte').first().click();
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await ouvrir(page, 'nouveau'); await page.getByLabel('Nom', { exact: true }).fill('Zibeline secrète');
  await page.evaluate(() => { setTimeout(() => { throw new TypeError('Zibeline secrète'); }); void Promise.reject(new Error('Zibeline secrète')); });
  await ouvrir(page, 'reglages');
  await page.getByText('Lire le journal').click();
  await expect(page.locator('.journal')).toContainText('page recherche');
  const j = (await page.locator('.journal').innerText()).toLowerCase();
  expect(j).toContain('page recherche'); expect(j).toContain('page fiche'); expect(j).toContain('erreur typeerror'); expect(j).toContain('appel get archive git trees main 200');
  for (const x of ['zibeline', 'secr', 'cafeti', 'camille', 'babel']) expect(j).not.toContain(x);
  await page.getByRole('button', { name: 'Effacer', exact: true }).click();
  await expect(page.locator('.journal')).toContainText('Rien pour l');
});

test('Une saisie quittée aussitôt n’est pas perdue', async ({ page }) => {
  await ouvrir(page, 'nouveau');
  await page.getByLabel('Nom', { exact: true }).fill('Écrit très vite');
  await page.locator('.barre').getByRole('link', { name: /Réglages/ }).click();
  await expect(page.getByRole('link', { name: 'Écrit très vite' })).toBeVisible();
});
