import assert from 'node:assert/strict';
import { test } from 'node:test';
import { lireFiche } from '../noyau/fiche.ts';
import { chercherSecrets } from '../noyau/secrets.ts';

const niveaux = (t: string) => chercherSecrets('f.md', t).map((p) => p.niveau);
// Assemblés ici pour que le contrôle du dépôt ne voie pas de faux secrets dans ce fichier.
const j = (...m: string[]) => m.join('');

test('B1 : jetons, clés et mots de passe bloquent, avec la ligne', () => {
  const faux = [j('gh', 'p_', 'a1B2'.repeat(9)), j('github', '_pat_', 'a1B2'.repeat(15)), j('-----BEGIN ', 'OPENSSH PRIVATE KEY-----'), j('-----BEGIN ', 'PRIVATE KEY-----'),
    j('AK', 'IA', 'ABCDEFGHIJKLMNOP'), j('s', 'k-ant-', 'a1B2'.repeat(8)), j('https://discord.com/api/web', 'hooks/123456/', 'a1B2'.repeat(8)),
    j('mot de ', 'passe : Tr0ub4dor'), j('PASS', 'WORD="correcthorse"'), j('api_', 'key: 9f8e7d6c5b'), j('postgres://moi:', 'secret99@hote/base')];
  for (const f of faux) {
    const r = chercherSecrets('f.md', `ligne un\n${f}\n`);
    assert.ok(r.some((p) => p.niveau === 'erreur' && p.ligne === 2), f);
    assert.ok(!JSON.stringify(r).includes(f), 'la valeur ne doit pas être répétée');
  }
});

test('B1 bis : pas de fausse alerte sur les repères et les phrases', () => {
  for (const t of ['mot de passe : <MOT_DE_PASSE>', 'token = process.env.TOKEN', 'Le mot de passe est dans Bitwarden.', 'mot de passe : voir Bitwarden', 'password: ${PASS}', 'const jeton = lireJeton()', 'https://exemple.fr:8006/', 'Version 10.0.40219', 'jeton: string'])
    assert.deepEqual(niveaux(t), [], t);
});

test('B2 : données personnelles signalées sans bloquer', () => {
  for (const t of [j('quelquun@', 'gmail.com'), j('192.168', '.1.20'), j('100.101', '.2.3'), j('C:\\Us', 'ers\\jean\\a'), j('C:/Us', 'ers/jean/a'), j('AA:BB:CC', ':DD:EE:FF')])
    assert.deepEqual(niveaux(t), ['attention'], t);
  for (const t of ['C:\\Users\\<vous>\\a', '%USERPROFILE%\\a', '1+a@users.noreply.github.com', '127.0.0.1', '8.8.8.8']) assert.deepEqual(niveaux(t), [], t);
});

const f = (guide: string) => `---\ntitre: E\nresume: R.\nsource: {type: aucune}\n---\n\n${guide}\n`;

test('B3 : un fichier de plus de 5 Mo est refusé et la Release proposée', () => {
  const r = lireFiche('scripts', 'essai', f('x'), [{ chemin: 'fichiers/gros.zip', taille: 5 * 1048576 + 1 }]);
  assert.ok(r.problemes.some((p) => p.message.includes('Release') && p.chemin.endsWith('gros.zip')));
  assert.deepEqual(lireFiche('scripts', 'essai', f('x'), [{ chemin: 'fichiers/juste.zip', taille: 5 * 1048576 }]).problemes, []);
});

test('B5 : images et liens ne sortent pas du dossier, sauf vers une autre fiche', () => {
  const ids = new Set(['essai', 'git']);
  for (const g of ['![a](../autre/images/a.webp)', '![a](/etc/a.png)', '![a](https://exemple.fr/pisteur.png)', '![a](..%2F..%2Fa.png)', '[a](../../docs/PLAN.md)', '[a](../../../secret)', '[a](javascript:alert)', '[a](file:///c:/x)', '[a](../inconnue/README.md)'])
    assert.ok(lireFiche('scripts', 'essai', f(g), [], { ids }).problemes.some((p) => p.niveau === 'erreur'), g);
  for (const g of ['[a](../git/README.md)', '[a](../../logiciels/git/README.md)', '[a](../../logiciels/git/)', '[a](https://exemple.fr)', '[a](#installation)'])
    assert.deepEqual(lireFiche('scripts', 'essai', f(g), [], { ids }).problemes, [], g);
});
