import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const range = new Map<string, string>();
Object.assign(globalThis, { localStorage: { getItem: (k: string) => range.get(k) ?? null, setItem: (k: string, v: string) => void range.set(k, v), removeItem: (k: string) => void range.delete(k) } });
const { effacerJournal, lireJournal, mot, noter, observer, route, trier } = await import('../app/src/coeur/journal.ts');
const { aVerifier, plusRecente } = await import('../app/src/coeur/maj.ts');
const { expireBientot, lireAcces } = await import('../app/src/coeur/acces.ts');
const { Souci } = await import('../app/src/coeur/pont.ts');

const catalogue = JSON.parse(readFileSync(new URL('../exemple/catalogue.json', import.meta.url), 'utf8')) as { entrees: { id: string; titre: string; resume: string; etiquettes: string[] }[] };
const JOUR = 86_400_000;

test('G29 : aucun mot d’une fiche, aucun jeton ni aucun nom de dépôt n’entre dans le journal', () => {
  const mots = catalogue.entrees.flatMap((e) => [e.id, e.titre, e.resume, ...e.etiquettes, ...e.titre.split(' ')]);
  for (const x of [...mots, 'ghp_' + 'a'.repeat(36), 'camille/babel', 'C:\\Users\\camille\\cle.txt', 'Cafetière', '192.168.1.20', 'https://exemple.fr/?q=secret', 'cafetiere.js:1:2']) {
    // Un mot de l'app (« fiche », « windows ») peut aussi être celui d'une fiche : il n'apprend rien d'elle.
    if (mot(x) !== '?') assert.ok(['parcours', 'windows', 'archive', 'fiche', 'recherche'].includes(x), `« ${x} » serait écrit`);
  }
});

test('G29 : une semaine d’usage, avec ses pannes, ne laisse que des codes', async () => {
  effacerJournal();
  const secret = 'ghp_' + 'b'.repeat(36), e = catalogue.entrees[0]!;
  const pont = observer({
    connexion: async () => ({ depot: 'camille/babel', partage: 'camille/babel-partage' }),
    api: async (_m: string, c: string) => { if (c.includes('coupe')) throw { genre: 'hors_ligne', code: 'injoignable' }; if (c.includes('user')) throw new Souci(secret, `${e.titre} ${secret}`); return { statut: 200, hors_ligne: false }; },
    texte: async () => e.resume,
    telecharger: async () => { throw { genre: 'corrompu', code: 'empreinteFausse', valeur: e.titre }; },
    montrer: async () => { throw new TypeError(e.titre); },
  } as never);
  await pont.connexion();
  for (const c of ['repos/camille/babel/git/trees/main?recursive=1', `repos/camille/babel/contents/${e.id}`, `repos/quelqu-un/${e.id}/readme`, 'user', 'repos/camille/babel/coupe']) await pont.api('GET', c).catch(() => {});
  await pont.telecharger({ id: e.id, nom: `${e.titre}.zip` } as never).catch(() => {}); await pont.montrer(`C:\\${e.titre}`).catch(() => {}); await pont.texte('x');
  noter('page', e.titre, secret);
  const j = lireJournal();
  assert.match(j, /appel GET archive git trees main 200 \d+/); assert.match(j, /appel GET autre readme 200/); assert.match(j, /refus GET archive hors_ligne injoignable/); assert.match(j, /refus telecharger corrompu empreinteFausse/);
  for (const x of [e.id, e.titre, e.resume, secret, 'camille', 'quelqu']) assert.ok(!j.toLowerCase().includes(x.toLowerCase()), x);
  effacerJournal(); assert.equal(lireJournal(), '');
});

test('Journal : sept jours et 400 lignes au plus, dates impossibles jetées', () => {
  const m = Date.now(), l = (d: number): [number, ...string[]] => [d, 'debut'];
  assert.equal(trier([l(m - 8 * JOUR), l(m - 6 * JOUR), l(m + JOUR)], m).length, 1);
  assert.equal(trier(Array.from({ length: 900 }, () => l(m)), m).length, 400);
  assert.deepEqual(route('repos/a/b/git/blobs/0123', 'a/b', 'a/b-partage'), ['archive', 'git', 'blobs']);
});

test('Mise à jour : comparée par nombres, une vérification par jour au plus, et aucune si elle est coupée', () => {
  assert.ok(plusRecente('0.10.0', '0.9.9')); assert.ok(plusRecente('1.0.0', '0.99.99')); assert.ok(!plusRecente('0.5.0', '0.5.0')); assert.ok(!plusRecente('0.4.9', '0.5.0'));
  const g = { coupee: false, vue: 10 * JOUR, nouvelle: null };
  assert.ok(!aVerifier(g, 10.5 * JOUR)); assert.ok(aVerifier(g, 11 * JOUR)); assert.ok(aVerifier(g, 9 * JOUR)); assert.ok(!aVerifier({ ...g, coupee: true }, 99 * JOUR));
});

test('P2 : les droits et la fin du jeton, tels que GitHub les écrit', () => {
  assert.deepEqual(lireAcces({ droits: 'gist, repo, workflow', expire: null }), { droits: ['gist', 'repo', 'workflow'], expire: null });
  assert.equal(lireAcces({ droits: null, expire: '2027-01-10 08:00:00 UTC' }).expire, Date.UTC(2027, 0, 10, 8));
  assert.equal(lireAcces({ droits: null, expire: '2027-01-10 08:00:00 +0100' }).expire, Date.UTC(2027, 0, 10, 7));
  assert.equal(lireAcces({ droits: null, expire: 'bientôt' }).expire, null);
  const fin = Date.UTC(2027, 0, 20), a = { droits: null, expire: fin };
  assert.ok(!expireBientot(a, fin - 15 * JOUR)); assert.ok(expireBientot(a, fin - 13 * JOUR)); assert.ok(!expireBientot({ droits: null, expire: null }, fin)); assert.ok(!expireBientot(null, fin));
});
