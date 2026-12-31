// Contenus piégés de tests/pieges, joués dans la vraie interface.
import { expect, test, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const piege = (n: string) => readFileSync(join(import.meta.dirname, '../../tests/pieges', n), 'utf8');
/** Note tout ce qui sortirait de l'app : une image de suivi suffit à dire qui lit, et quand. */
function surveiller(page: Page) {
  const dehors: string[] = [], erreurs: string[] = [];
  page.on('request', (r) => { if (!/^(http:\/\/localhost:1430|blob:http:\/\/localhost:1430|data:)/.test(r.url())) dehors.push(r.url()); });
  page.on('pageerror', (e) => erreurs.push(e.message)); page.on('popup', (p) => dehors.push(`fenêtre ${p.url()}`)); page.on('dialog', (d) => { dehors.push('dialogue'); void d.dismiss(); });
  return { dehors, erreurs };
}
async function inoffensif(page: Page, zone: string, vu: ReturnType<typeof surveiller>) {
  const z = page.locator(zone); await expect(z).toContainText('Texte visible après les pièges.'); await expect(z.getByText('Texte visible avant les pièges.')).toBeVisible();
  const reste = await z.evaluate((n) => [...n.querySelectorAll('*')].flatMap((e) => [
    ...(/^(script|style|iframe|object|embed|form|link|meta|base|svg|math|video|audio|source|textarea|select)$/i.test(e.tagName) ? [e.tagName] : []),
    ...(e.tagName === 'INPUT' && (e as HTMLInputElement).type !== 'checkbox' ? ['INPUT'] : []),
    ...[...e.attributes].filter((a) => /^on|^(style|srcdoc|srcset|ping|target|formaction|xlink:href)$/i.test(a.name) || (/^(href|src)$/.test(a.name) && /^\s*(javascript|vbscript|data:text|file|ms-|babel)/i.test(a.value))).map((a) => `${e.tagName} ${a.name}=${a.value}`)]));
  expect(reste).toEqual([]);
  // Chaque lien : le système ne reçoit que des adresses de sites.
  for (const a of await z.locator('a').all()) await a.click({ force: true, timeout: 3000 }).catch(() => {});
  const ouverts = (await page.evaluate(() => (window as any).__pont.journal as string[])).filter((x) => x.startsWith('ouvrir '));
  for (const o of ouverts) expect(o).toMatch(/^ouvrir https?:\/\//);
  expect(await page.evaluate(() => (window as any).__pirate)).toBeUndefined();
  expect(await page.evaluate(() => typeof (window as any).__pont.api)).toBe('function');
  expect(vu.dehors).toEqual([]); expect(vu.erreurs).toEqual([]);
}

test('P5 : un README piégé ne fait rien et ne prévient personne', async ({ page }) => {
  const vu = surveiller(page);
  await page.goto('/#/'); await page.locator('main h1').waitFor();
  await page.evaluate(async ([texte, svg]) => {
    const f = (window as any).__pont.faux, sha = await f.poser(new TextEncoder().encode(svg));
    f.autres.set('repos/camille/veilleuse/readme', { path: 'README.md', content: btoa(String.fromCharCode(...new TextEncoder().encode(`${texte}\n\n![piège](docs/piege.svg)`))) });
    f.autres.set('repos/camille/veilleuse/git/trees/HEAD?recursive=1', { tree: [{ path: 'docs/piege.svg', type: 'blob', sha, size: 900 }] });
  }, [piege('page.md'), piege('image.svg')]);
  await page.evaluate(() => { location.hash = '#/fiche/veilleuse'; });
  await inoffensif(page, '.readme', vu);
  await expect(page.getByRole('heading', { level: 1, name: 'Veilleuse' })).toBeVisible();
});

test("P5 : le même texte dans une fiche, à l'aperçu comme à la lecture", async ({ page }) => {
  const vu = surveiller(page);
  await page.goto('/#/modifier/detartrer-cafetiere'); await page.getByLabel('Texte du guide').fill(piege('page.md'));
  await page.getByRole('button', { name: 'Aperçu' }).click(); await inoffensif(page, '.apercu .guide', vu);
  // Et l'enregistrement refuse ce qui sort de l'archive.
  await page.getByRole('button', { name: 'Publier les modifications' }).click(); await expect(page.locator('.problemes [class=erreur]').first()).toBeVisible();
});

test("P5 : une adresse de page mal écrite n'arrête pas l'app", async ({ page }) => {
  const vu = surveiller(page);
  for (const h of ['fiche/%zz', 'fiche/<img src=x onerror=window.__pirate=1>', 'recherche?q=%3Cscript%3Ewindow.__pirate%3D1%3C/script%3E', 'fiche/../../..', 'fiche/__proto__', 'constructor/x', `fiche/${'a'.repeat(5000)}`]) {
    await page.goto('about:blank'); await page.goto(`/#/${h}`); await expect(page.locator('main')).toBeVisible();
  }
  expect(await page.evaluate(() => (window as any).__pirate)).toBeUndefined(); expect(vu.erreurs).toEqual([]);
});

test("P3 : un fichier ajouté dit ce qu'il révèle, et une photo se nettoie", async ({ page }) => {
  await page.goto('/#/nouveau'); await page.getByText('Mes fichiers').click();
  await page.getByLabel('Nom', { exact: true }).fill('Photos'); await page.getByLabel('Résumé en une phrase').fill('Un essai.');
  // Un PNG d'un point, avec un bloc de position.
  const position = Buffer.alloc(80); position.write('MM\0*', 0, 'latin1'); position.writeUInt32BE(8, 4); position.writeUInt16BE(1, 8); position.writeUInt16BE(0x8825, 10); position.writeUInt16BE(4, 12); position.writeUInt32BE(1, 14); position.writeUInt32BE(30, 18);
  position.writeUInt16BE(1, 30); position.writeUInt16BE(2, 32); position.writeUInt16BE(5, 34); position.writeUInt32BE(3, 36); position.writeUInt32BE(50, 40);
  const nu = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'), bloc = Buffer.alloc(12 + position.length); bloc.writeUInt32BE(position.length, 0); bloc.write('eXIf', 4); position.copy(bloc, 8);
  const png = Buffer.concat([nu.subarray(0, 33), bloc, nu.subarray(33)]);
  const lourd = Buffer.concat([Buffer.from('%PDF-1.7 << /Author (Ada Lovelace) >>'), Buffer.alloc(9 << 20, ' ')]);
  await page.evaluate(([a, b, c]) => { const o = (s: string) => Uint8Array.from(atob(s), (x) => x.charCodeAt(0)); (window as any).__choix = { 'plage.png': o(a!), 'notice.pdf': o(b!), 'gros.pdf': o(c!) }; }, [png.toString('base64'), Buffer.from(piege('document.pdf.txt')).toString('base64'), lourd.toString('base64')]);
  await page.getByRole('button', { name: 'Ajouter des fichiers' }).click();
  const c = page.locator('.constats'), publier = page.getByRole('button', { name: 'Publier la fiche' });
  await expect(c).toContainText('position GPS'); await expect(c).toContainText('Ada (la vraie) Lovelace'); await expect(c).toContainText('nom de personne ou de société : Ada Lovelace');
  await expect(publier).toBeDisabled(); await expect(page.locator('.publier')).toContainText('Regarder ce que contiennent les fichiers');
  await c.scrollIntoViewIfNeeded(); if (process.env.CAPTURES) await page.screenshot({ path: join(process.env.CAPTURES, 'constats.png') });
  await c.getByRole('button', { name: 'Retirer ces informations de plage.png' }).click(); await expect(c).not.toContainText('position GPS');
  await c.getByLabel(/je garde ces fichiers/).check(); await expect(publier).toBeEnabled(); await publier.click();
  await expect(page.getByRole('heading', { level: 1, name: 'Photos' })).toBeVisible();
  const envoye = await page.evaluate(() => { const f = (window as any).__pont.faux, [, s] = [...f.fichiers].find(([c]: [string]) => c.endsWith('/plage.png')); return [...f.blobs.get(s)]; });
  expect(Buffer.from(envoye).equals(nu)).toBe(true);
});
