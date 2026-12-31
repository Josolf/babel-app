import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import ts from 'typescript';
import { t } from '../noyau/textes.ts';

const racine = new URL('..', import.meta.url), lire = (f: string) => readFileSync(new URL(f, racine), 'utf8');
const fichiers = (d: string, ext: RegExp): string[] => readdirSync(new URL(d, racine), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? fichiers(`${d}/${e.name}`, ext) : ext.test(e.name) ? [`${d}/${e.name}`] : []));
/** Hors de l'app : l'outil en ligne de commande et la démonstration des essais. Les mots des salles servent à chercher, pas à lire. */
const SANS = /noyau\/(cli\.ts|textes|salles\.ts)|faux-github|faux-moteur|pont-demo/;
const sources = [...fichiers('app/src', /\.tsx?$/), ...fichiers('noyau', /\.ts$/)].filter((f) => !SANS.test(f));

/** Ce qui ressemble à une phrase sans en être une : réglages techniques, mise en page, noms propres et syntaxe. */
const TECHNIQUE = [/^\s*(winget|git) /, /^Bearer ?$/, /^https:\/\/\S+$/, /:root\{/, /```/, /^<!-- /, /<head>|<!doctype /, /^…$/, /^\.cartes a$/, /^image\/|^application\//, /^[\w-]+(\[[^\]]*\])?( [>.#\w[-][\w[\]=":.()-]*)+$/];
const phrase = (s: string) => /[à-ÿÀ-ß’«»…]|\p{L}{2,}['’ ]\p{L}/u.test(s) && !TECHNIQUE.some((r) => r.test(s));
/** Un mot seul avec sa majuscule : un bouton ou un titre, sauf pour ces noms de touches, d'erreurs et d'outils. */
const MOT_SEUL = /^\p{Lu}\p{Ll}{2,}( :)?\s*$/u, NOMS = /^(Escape|Enter|Home|Files|Contents|Error|Souci|Babel|Android|Bearer) ?$/;
const ATTRIBUTS_LUS = /^(aria-label|title|alt|placeholder|label)$/;

test('textes : aucune phrase écrite en dur dans l’interface ni dans les règles', () => {
  const trouves: string[] = [];
  for (const f of sources) {
    const source = ts.createSourceFile(f, lire(f), ts.ScriptTarget.Latest, true, f.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    const note = (n: ts.Node, s: string) => trouves.push(`${f}:${source.getLineAndCharacterOfPosition(n.getStart()).line + 1} ${s.trim().slice(0, 60)}`);
    const voir = (n: ts.Node): void => {
      if (ts.isJsxText(n)) { if (/\p{L}{2}/u.test(n.text) && !/^\s*https:\/\/\S+\s*$/.test(n.text)) note(n, n.text); return; }
      if (ts.isJsxAttribute(n)) {
        const nom = n.name.getText();
        if (/^(className|style)$/.test(nom)) return;
        if (ATTRIBUTS_LUS.test(nom) && n.initializer && ts.isStringLiteral(n.initializer) && /^\p{Lu}\p{Ll}/u.test(n.initializer.text)) { note(n, n.initializer.text); return; }
      }
      if ((ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n) || ts.isTemplateHead(n) || ts.isTemplateMiddleOrTemplateTail(n)) && (phrase(n.text) || (MOT_SEUL.test(n.text) && !NOMS.test(n.text)))) note(n, n.text);
      ts.forEachChild(n, voir);
    };
    voir(source);
  }
  assert.deepEqual(trouves, []);
});

test('textes : tout ce qui est écrit sert', () => {
  const tout = sources.map(lire).join('\n'), oublies: string[] = [];
  for (const [section, l] of Object.entries(t)) {
    if (['natif', 'droits', 'salles', 'tours', 'chromas'].includes(section)) continue;
    for (const k of Object.keys(l)) if (!new RegExp(`\\bt\\.${section}\\.${k}\\b`).test(tout)) oublies.push(`${section}.${k}`);
  }
  assert.deepEqual(oublies, []);
});

test('textes : chaque erreur du système a sa phrase, et Rust comme Kotlin n’envoient que des noms', () => {
  const codes = new Set<string>();
  for (const f of [...fichiers('moteur/src', /\.rs$/), ...fichiers('app/src-tauri/src', /\.rs$/), ...fichiers('app/android/moteur/src', /\.rs$/), ...fichiers('cli/src', /\.rs$/), ...fichiers('app/android/app/src/main/java', /\.kt$/)]) {
    const s = lire(f).split('#[cfg(test)]')[0]!;
    for (const m of s.matchAll(/(?:Erreur(?:::new)?|Self::new)\("\w+", "([^"]*)"|(?:Erreur|Self)::autre\("([^"]*)"|"code", "([^"]*)"/g)) codes.add((m[1] ?? m[2] ?? m[3])!);
  }
  assert.ok(codes.size > 30, `${codes.size} codes lus`);
  assert.deepEqual([...codes].filter((c) => !Object.hasOwn(t.natif, c)), []);
  assert.deepEqual(Object.keys(t.natif).filter((c) => !codes.has(c)), []);
});

test('textes : chaque salle, chaque tour et chaque chroma a son nom', async () => {
  const { LISTE_SALLES } = await import('../noyau/salles.ts');
  const { styles } = JSON.parse(lire('app/src/images/tours/tours.json')) as { styles: Record<string, { chromas: string[] }> };
  const egal = (noms: object, attendus: Iterable<string>) => assert.deepEqual(Object.keys(noms).sort(), [...new Set(attendus)].sort());
  egal(t.salles, LISTE_SALLES); egal(t.tours, Object.keys(styles)); egal(t.chromas, Object.values(styles).flatMap((s) => s.chromas));
});

test('textes : l’outil en ligne de commande a les mêmes messages', async () => {
  // @ts-expect-error un script sans types
  const { messages } = await import('../outils/messages-cli.mjs');
  assert.equal(lire('cli/src/messages.json').replaceAll('\r', ''), messages(), 'lancer : node outils/messages-cli.mjs');
});
