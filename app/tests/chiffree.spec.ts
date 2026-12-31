import { expect, test, type Page } from '@playwright/test';

const ouvrir = async (p: Page, chemin = '', scenario = 'chiffree', plus = '') => { await p.goto(`/?scenario=${scenario}${plus}#/${chemin}`); await p.locator('main').waitFor(); };
const moteur = <T>(p: Page, f: (m: any) => T) => p.evaluate(`(${f})(window.__pont.coffre)`) as Promise<T>;
const MOTS = 'abeille bouton cerise dragon encre fusée guitare horloge'.split(' ');

test('G1 : créer un Babel chiffré dans un dépôt vide, avec trois mots à retaper', async ({ page }) => {
  await ouvrir(page, '', 'depot-vide');
  await expect(page.getByRole('heading', { name: 'Créer mon Babel' })).toBeVisible();
  await page.getByRole('button', { name: 'Voir mes huit mots' }).click();
  await expect(page.locator('.phrase li')).toHaveText(MOTS);
  await page.getByRole('button', { name: 'Je les ai notés' }).click();
  await page.getByLabel('Mot numéro 2').fill('bouton'); await page.getByLabel('Mot numéro 5').fill('encre'); await page.getByLabel('Mot numéro 7').fill('piano');
  await page.getByRole('button', { name: 'Créer mon Babel' }).click();
  await expect(page.getByRole('alert')).toContainText('Un des mots n\'est pas le bon');
  await page.getByLabel('Mot numéro 7').fill('Guitare');
  await page.getByRole('button', { name: 'Créer mon Babel' }).click();
  await page.getByRole('link', { name: 'Ajouter une première fiche' }).click();
  await expect(page.getByLabel('Nom', { exact: true })).toBeVisible();
});

test('G2 : un nouvel appareil ouvre avec les huit mots, ou avec un code accepté ailleurs', async ({ page }) => {
  await ouvrir(page, '', 'chiffree-fermee');
  await expect(page.getByRole('heading', { name: 'Ouvrir mon Babel' })).toBeVisible();
  await page.getByLabel(/Les huit mots/).fill('un deux trois quatre cinq six sept huit');
  await page.getByRole('button', { name: 'Ouvrir', exact: true }).click();
  await expect(page.getByRole('alert')).toContainText('Ces mots n\'ouvrent pas');
  await page.getByLabel(/Code affiché/).fill('0123456789abcdef');
  await expect(page.getByLabel(/Code affiché/)).toHaveValue('0123-4567-89AB-CDEF');
  await page.getByRole('button', { name: 'Demander l\'accès' }).click();
  await expect(page.locator('.chiffres')).toHaveText('4821');
  await moteur(page, (m) => { m.repondu = true; });
  await expect(page.locator('.carte', { hasText: 'Veilleuse' })).toBeVisible({ timeout: 8000 });
  await ouvrir(page, 'x', 'chiffree-fermee'); await page.reload();
  await page.getByLabel(/Les huit mots/).fill(MOTS.join('  '));
  await page.getByRole('button', { name: 'Ouvrir', exact: true }).click();
  await expect(page.locator('.carte').first()).toBeVisible();
});

test('G3 : ajouter, renommer et retirer un appareil', async ({ page }) => {
  await ouvrir(page, 'reglages');
  await expect(page.getByText(/Un seul appareil/)).toBeVisible();
  await page.goto('/?scenario=chiffree#/appareils');
  await page.getByRole('button', { name: 'Ajouter un appareil' }).click();
  await expect(page.locator('.code-montre')).toHaveText('0123-4567-89AB-CDEF');
  await moteur(page, (m) => { m.repondu = true; });
  await expect(page.locator('.confirmer .chiffres')).toHaveText('4821', { timeout: 8000 });
  await page.getByRole('button', { name: 'Accepter' }).click();
  await expect(page.locator('.lignes > li')).toHaveCount(2);
  await page.getByRole('button', { name: 'Renommer Mon téléphone' }).click();
  await page.getByLabel('Nouveau nom').fill('Téléphone du salon'); await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'Retirer Téléphone du salon' }).click();
  await page.getByRole('button', { name: 'Retirer cet appareil' }).click();
  await expect(page.locator('.lignes > li')).toHaveCount(1);
});

test('Une fiche chiffrée se lit, se modifie, et ses images s’affichent', async ({ page }) => {
  await ouvrir(page, 'fiche/support-routeur');
  await expect(page.locator('.grande img')).toBeVisible();
  expect(await page.locator('.grande img').evaluate((i: HTMLImageElement) => i.decode().then(() => i.naturalWidth))).toBeGreaterThan(0);
  await expect(page.locator('.fichiers li').first()).toBeVisible();
  await page.getByRole('link', { name: 'Modifier' }).click();
  await page.locator('textarea').fill((await page.locator('textarea').inputValue()) + '\n\nUne phrase ajoutée.');
  await page.getByRole('button', { name: 'Publier' }).click();
  await expect(page.locator('.guide').first()).toContainText('Une phrase ajoutée.');
  // Rien n'est parti en clair vers GitHub.
  expect(await page.evaluate(() => (window as any).__pont.faux.journal.filter((x: string) => !x.startsWith('GET')))).toEqual([]);
});

test('G12 : l’historique montre ce qui a changé, et revenir crée une nouvelle version', async ({ page }) => {
  await ouvrir(page, 'modifier/support-routeur');
  const texte = page.locator('textarea'), avant = await texte.inputValue();
  await texte.fill(avant.replace('deux', 'trois') + '\n\nAjout très récent.');
  await page.getByRole('button', { name: 'Publier' }).click();
  await page.getByText('Versions précédentes', { exact: false }).first().click();
  await page.getByRole('button', { name: 'Voir ce qui a changé' }).click();
  await expect(page.locator('.diff ins').last()).toContainText('Ajout très récent.');
  await page.getByRole('button', { name: 'Revenir à cette version' }).click();
  await expect(page.locator('.fiche-texte .guide').first()).not.toContainText('Ajout très récent.');
  await page.goto('/?scenario=chiffree#/modifier/support-routeur');
  await expect(texte).toHaveValue(avant);
  expect(await moteur(page, (m) => m.versions.get(m.fiches.get('support-routeur').jeton).avant.length)).toBe(2);
});

test('G13 : corbeille, « Annuler », remise à l’identique même si le nom a été repris', async ({ page }) => {
  await ouvrir(page, 'fiche/veilleuse');
  await page.getByText('Archiver ou supprimer').click();
  await page.getByRole('button', { name: 'Mettre à la corbeille' }).click();
  await page.locator('.avis').getByRole('button', { name: 'Annuler' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Veilleuse' })).toBeVisible();
  const avant = await moteur(page, (m) => m.fiches.get('veilleuse').jeton);
  await page.getByText('Archiver ou supprimer').click();
  await page.getByRole('button', { name: 'Mettre à la corbeille' }).click();
  await expect(page.locator('.carte', { hasText: 'Veilleuse' })).toHaveCount(0);
  await moteur(page, (m) => { m.fiches.set('veilleuse', { ...m.fiches.get('7-zip'), id: 'veilleuse' }); });
  await page.goto('/?scenario=chiffree#/corbeille');
  await expect(page.locator('.lignes > li')).toContainText('30 jours');
  await page.getByRole('button', { name: 'Remettre Veilleuse' }).click();
  await expect(page.locator('.lignes > li')).toHaveCount(0);
  expect(await moteur(page, (m) => m.fiches.get('veilleuse-2').jeton)).toBe(avant);
});

test('60 : sous-rayons à toute profondeur, compteurs cumulés, déplacement sans casser les liens', async ({ page }) => {
  await ouvrir(page, 'modifier/7-zip');
  const rayon = page.getByRole('combobox', { name: /^Catégorie/ });
  await rayon.selectOption('+');
  await page.getByRole('combobox', { name: /^Dans/ }).selectOption('logiciels');
  await page.getByLabel('Nom de la catégorie').fill('Archives ZIP');
  await page.getByRole('button', { name: 'Publier' }).click();
  await expect(page.locator('.chemin li')).toHaveText(['Logiciels', 'Archives ZIP']);
  await page.goto('/?scenario=chiffree#/');
  const nombre = await page.locator('.menu a', { hasText: 'Logiciels' }).locator('span').textContent();
  await page.locator('.menu').getByRole('button', { name: /Logiciels/ }).click();
  await expect(page.locator('.menu a', { hasText: 'Archives ZIP' }).locator('span')).toHaveText('1');
  await page.locator('.menu a', { hasText: 'Logiciels' }).click();
  await expect(page.locator('.carte', { hasText: '7-Zip' })).toBeVisible();
  await expect(page.locator('.carte')).toHaveCount(Number(nombre));
  await page.locator('.sous-rayons a').click();
  await expect(page.locator('.carte')).toHaveCount(1);
  await page.getByRole('button', { name: 'Modifier ce rayon' }).click();
  await page.getByRole('combobox', { name: /^Son emplacement/ }).selectOption('scripts');
  await page.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(page).toHaveURL(/categorie=scripts(%2F|\/)archives-zip/);
  await expect(page.locator('.carte', { hasText: '7-Zip' })).toBeVisible();
  await page.goto('/?scenario=chiffree#/fiche/7-zip');
  await expect(page.locator('.chemin li')).toHaveText(['Scripts', 'Archives ZIP']);
});

test('201 : une fiche peut avoir des étapes, et les cases cochées suivent, groupées', async ({ page }) => {
  await ouvrir(page, 'nouveau');
  await page.getByText('Juste du texte').click();
  await page.getByLabel('Nom', { exact: true }).fill('Mon rangement');
  await page.getByRole('combobox', { name: /^Catégorie/ }).selectOption('procedures');
  await page.getByLabel('Résumé', { exact: false }).first().fill('Tout ranger dans l’ordre.');
  await page.getByRole('button', { name: 'Ajouter une étape' }).click();
  await page.getByLabel(/Nom de l.étape/).fill('D’abord');
  await page.getByLabel('Ajouter une fiche…', { exact: true }).selectOption('7-zip');
  await page.getByLabel('Ajouter une fiche…', { exact: true }).selectOption('veilleuse');
  await page.locator('textarea').fill('Suivre les étapes.');
  await page.getByRole('button', { name: 'Publier' }).click();
  await expect(page.locator('.etapes li li')).toHaveCount(2);
  await page.getByRole('checkbox', { name: /Veilleuse/ }).check();
  await expect(page.locator('.progression')).toContainText('2');
  await expect.poll(() => moteur(page, (m) => m.petits['coches/mon-rangement']), { timeout: 9000 }).toEqual(['veilleuse']);
  expect(await moteur(page, (m) => m.journal.filter((x: string) => x === 'publier petit').length)).toBe(1);
});

test('A4 : recopie vers une archive chiffrée, comparée, sans toucher à l’ancienne', async ({ page }) => {
  await ouvrir(page, 'parcours/pc-neuf', 'creation');
  await page.getByRole('checkbox', { name: /Veilleuse/ }).check();
  const nombre = await page.evaluate(async () => { const c = JSON.parse((window as any).__pont.faux.lire('catalogue.json')); return c.entrees.length + c.parcours.length; });
  await page.goto('/?scenario=creation#/reglages');
  await page.getByRole('link', { name: 'Voir comment' }).click();
  await page.evaluate(() => { const f = (window as any).__pont.faux; f.depart = f.tete; f.autres.set('repos/camille/babel-archive/git/trees/main?recursive=1', { truncated: false, tree: [] }); });
  await page.getByRole('button', { name: 'Créer ce dépôt privé' }).click();
  await page.getByRole('button', { name: 'Voir mes huit mots' }).click();
  await page.getByRole('button', { name: 'Je les ai notés' }).click();
  await page.getByLabel('Mot numéro 2').fill('bouton'); await page.getByLabel('Mot numéro 5').fill('encre'); await page.getByLabel('Mot numéro 7').fill('guitare');
  await page.getByRole('button', { name: 'Créer mon Babel' }).click();
  await page.getByRole('link', { name: /Reprendre les fiches/ }).or(page.getByRole('button', { name: 'Recopier les fiches' })).first().click();
  const lancer = page.getByRole('button', { name: 'Recopier les fiches' });
  if (await lancer.isVisible().catch(() => false)) await lancer.click();
  await expect(page.getByText('Tout est identique à l\'original')).toBeVisible({ timeout: 20_000 });
  expect(await moteur(page, (m) => m.fiches.size)).toBe(nombre);
  expect(await moteur(page, (m) => m.petits['coches/pc-neuf'])).toEqual(['veilleuse']);
  expect(await page.evaluate(() => { const f = (window as any).__pont.faux; return f.tete === f.depart && !f.journal.some((x: string) => !x.startsWith('GET')); })).toBe(true);
  await page.goto('/?scenario=creation#/fiche/pc-neuf');
  await expect(page.locator('.etapes li li').first()).toBeVisible();
});

test('G4 : une bibliothèque remise en arrière est signalée, et rien ne s’écrit sans accord', async ({ page }) => {
  await ouvrir(page);
  await moteur(page, (m) => { m.recul = [12, 9]; });
  await page.goto('/?scenario=chiffree#/corbeille');
  await page.evaluate(() => { const d = Date.now; Date.now = () => d() + 60_000; dispatchEvent(new Event('focus')); });
  await expect(page.locator('.bandeau.erreur')).toContainText('9 au lieu de 12');
  await page.getByRole('button', { name: /C'est voulu/ }).click();
  await expect(page.locator('.bandeau.erreur')).toHaveCount(0);
});

test('Chiffrée : aucun écran ne déborde, sur PC étroit comme sur téléphone', async ({ page }) => {
  for (const [largeur, plus] of [[640, ''], [360, '&telephone']] as const) {
    await page.setViewportSize({ width: largeur, height: 760 });
    for (const c of ['', 'recherche?categorie=logiciels', 'fiche/support-routeur', 'modifier/7-zip', 'reglages', 'appareils', 'corbeille']) {
      await page.goto('about:blank'); await ouvrir(page, c, 'chiffree', plus);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${c} à ${largeur}`).toBeLessThanOrEqual(0);
    }
    for (const s of ['chiffree-fermee', 'depot-vide']) { await ouvrir(page, '', s, plus); expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), `${s} à ${largeur}`).toBeLessThanOrEqual(0); }
  }
});

test('Entretien : vérifier relit tout, alléger demande une confirmation', async ({ page }) => {
  await ouvrir(page, 'reglages');
  await page.getByRole('button', { name: 'Vérifier l\'archive' }).click();
  await expect(page.getByText('Tout est lisible et intact.')).toBeVisible();
  await page.locator('summary', { hasText: 'Alléger' }).click();
  await page.getByRole('button', { name: 'Alléger l\'historique' }).click();
  expect(await moteur(page, (m) => m.journal.includes('alleger'))).toBe(false);
  await page.getByRole('button', { name: 'Copier, puis alléger' }).click();
  await expect(page.locator('.avis')).toContainText('allégé');
});

test('une carte mal formée, écrite par un autre outil, ne casse ni la liste, ni la recherche, ni sa fiche', async ({ page }) => {
  await ouvrir(page);
  await moteur(page, (m) => { const c = m.fiches.get('veilleuse'); m.fiches.set('veilleuse', { ...c, infos: { titre: 3, resume: null, etiquettes: ['a', 7, null], images: 2, source: 'x', fichiers: [{}], liens: {} } }); });
  await page.evaluate(() => { location.hash = '#/reglages'; });
  await page.getByRole('button', { name: 'Actualiser' }).first().click();
  await page.evaluate(() => { location.hash = '#/'; });
  await expect(page.locator('.rayons')).toBeVisible();
  await page.evaluate(() => { location.hash = '#/recherche?q=veilleuse'; });
  await expect(page.locator('.carte', { hasText: 'veilleuse' })).toBeVisible();
  await page.evaluate(() => { location.hash = '#/fiche/veilleuse'; });
  await expect(page.locator('.fiche-texte')).toBeVisible();
});

test('Entretien : exporter en clair prévient, puis dit où c’est écrit', async ({ page }) => {
  await ouvrir(page, 'reglages');
  await page.locator('summary', { hasText: 'Exporter en clair' }).click();
  await expect(page.getByText('Il se lit sans Babel')).toBeVisible();
  await page.getByRole('button', { name: 'Choisir un dossier' }).click();
  await expect(page.locator('.avis')).toContainText('écrites en clair');
  await expect(page.getByRole('button', { name: 'Ouvrir le dossier' })).toBeVisible();
});

test('Conflit : la version de l’autre appareil est montrée, et la mienne se publie par-dessus seulement si je le veux', async ({ page }) => {
  await ouvrir(page, 'modifier/veilleuse');
  await page.locator('textarea').fill('Ma version.');
  await moteur(page, (m) => { const c = m.fiches.get('veilleuse'), v = m.versions.get(c.jeton), neuf = 'Jautre01'; m.versions.set(neuf, { ...v, jeton: neuf, texte: v.texte + '\n\nVersion de l’autre.', avant: [{ jeton: v.jeton, date: v.date, appareil: v.appareil }] }); m.fiches.set('veilleuse', { ...c, jeton: neuf }); });
  await page.getByRole('button', { name: 'Publier les modifications' }).click();
  await expect(page.locator('.conflit')).toContainText('Version de l’autre.');
  expect(await moteur(page, (m) => m.fiches.get('veilleuse').jeton)).toBe('Jautre01');
  await page.locator('.conflit').getByRole('button', { name: 'Publier la mienne' }).click();
  await expect(page.locator('.fiche-texte')).toContainText('Ma version.');
});
