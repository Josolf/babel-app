import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

const cli = join(import.meta.dirname, '..', 'noyau', 'cli.ts');

test('A7 et ligne de commande : nouveau, index, verifier', () => {
  const dir = mkdtempSync(join(tmpdir(), 'babel-'));
  try {
    execFileSync('git', ['init', '-q'], { cwd: dir });
    writeFileSync(join(dir, 'README.md'), '# B\n<!-- index:debut -->\n<!-- index:fin -->\n');
    const lancer = (...a: string[]) => { const r = spawnSync(process.execPath, [cli, ...a], { env: { ...process.env, BABEL_RACINE: dir, GITHUB_ACTIONS: '' }, encoding: 'utf8' }); return { code: r.status, texte: r.stdout + r.stderr }; };
    assert.equal(lancer('index').code, 0);
    assert.equal(lancer('verifier').code, 0);
    const n = lancer('nouveau', 'logiciels', 'Éditeur œuvre', '--winget', 'A.B', '--resume', 'Un éditeur.', '--etiquettes', 'a,b');
    assert.equal(n.code, 0, n.texte);
    assert.match(readFileSync(join(dir, 'logiciels/editeur-oeuvre/README.md'), 'utf8'), /titre: Éditeur œuvre/);
    assert.equal(lancer('nouveau', 'scripts', 'Editeur oeuvre').code, 1, 'identifiant déjà pris');
    const v = lancer('verifier');
    assert.equal(v.code, 1); assert.match(v.texte, /npm run index/);
    assert.equal(lancer('index').code, 0);
    const ok = lancer('verifier');
    assert.equal(ok.code, 0, ok.texte); assert.match(ok.texte, /à compléter : logiciels\/editeur-oeuvre/);
    writeFileSync(join(dir, 'fuite.md'), 'mot de passe : ' + 'Abc' + '12345!\n');
    assert.equal(lancer('verifier').code, 1, 'un secret hors des fiches est vu aussi');
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('Les fichiers joints ne sont jamais convertis par git', () => {
  const r = execFileSync('git', ['check-attr', 'text', '--', 'scripts/x/fichiers/a.ps1', 'modeles-3d/y/fichiers/sous/b.scad'], { cwd: join(import.meta.dirname, '..'), encoding: 'utf8' });
  assert.equal(r.match(/text: unset/g)?.length, 2, r);
});
