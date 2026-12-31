import assert from 'node:assert/strict';
import { cleDeVue, vues } from '../noyau/parcours.ts';
import { chercher, preparer } from '../noyau/recherche.ts';
import { existsSync } from 'node:fs';
import { test } from 'node:test';
import { LISTE_SALLES, salleDe } from '../noyau/salles.ts';
import { composer, decouper, lireFiche } from '../noyau/fiche.ts';
import { lireDepot } from '../noyau/depot.ts';
import { DEBUT, FIN, genererIndex } from '../noyau/index.ts';
import { depotDe, type Element, type Source } from '../noyau/types.ts';

const GUIDE = 'Une phrase de guide assez longue pour compter comme un vrai guide, répétée pour passer le seuil prévu. '.repeat(2);
const fiche = (source: string, guide = GUIDE, plus = '') => `---\ntitre: Essai\nresume: Un essai.\nsource: ${source}\n${plus}---\n\n${guide}`;
const depot = (fichiers: Record<string, string>) => {
  const elements: Element[] = Object.entries(fichiers).map(([chemin, t]) => ({ chemin, taille: Buffer.byteLength(t) }));
  return lireDepot(elements, (c) => fichiers[c]!);
};
const README = `# Babel\n${DEBUT}\n${FIN}\nfin\n`;

test('A1 : une fiche valide de chaque type de source est acceptée', () => {
  const sources = ['{type: github, depot: camille/veilleuse}', '{type: winget, id: 7zip.7zip}', '{type: lien, url: "https://exemple.fr/a"}',
    `{type: fichiers, fichiers: [{nom: a.zip, release: x-v1, taille: 12, sha256: "${'a'.repeat(64)}"}]}`, '{type: aucune}'];
  for (const s of sources) {
    const r = lireFiche('logiciels', 'essai', fiche(s), []);
    assert.deepEqual(r.problemes, [], s);
    assert.ok(r.entree);
  }
});

test('A2 : un champ obligatoire manquant est nommé, avec le fichier', () => {
  for (const [champ, texte] of [['titre', '---\nresume: a\nsource: {type: aucune}\n---\n'], ['resume', '---\ntitre: a\nsource: {type: aucune}\n---\n'], ['source', '---\ntitre: a\nresume: b\n---\n']] as const) {
    const r = lireFiche('scripts', 'essai', texte, []);
    assert.equal(r.entree, undefined);
    assert.ok(r.problemes.some((p) => p.niveau === 'erreur' && p.message.includes(champ) && p.chemin === 'scripts/essai/README.md'), champ);
  }
  assert.match(lireFiche('scripts', 'essai', 'sans en-tête', []).problemes[0]!.message, /en-tête/);
  assert.match(lireFiche('scripts', 'essai', '---\ntitre: [a\n---\n', []).problemes[0]!.message, /illisible/);
});

test('A2 bis : valeurs refusées dans la source et les champs', () => {
  for (const s of ['{type: github, depot: "veilleuse"}', '{type: github, depot: "a/b; rm"}', '{type: winget, id: "a && b"}', '{type: lien, url: "javascript:alert(1)"}', '{type: autre}',
    '{type: fichiers, fichiers: [{nom: "../a.exe", release: x, taille: 1, sha256: "' + 'a'.repeat(64) + '"}]}']) {
    assert.equal(lireFiche('scripts', 'essai', fiche(s), []).entree, undefined, s);
  }
  assert.equal(lireFiche('scripts', 'essai', fiche('{type: aucune}', GUIDE, 'verifie_le: 31/12/2026\n'), []).entree, undefined);
  assert.equal(lireFiche('scripts', 'Mon Essai', fiche('{type: aucune}'), []).entree, undefined);
});

test('A3 : deux entrées avec le même identifiant sont refusées, chemins cités', () => {
  const { problemes } = depot({ 'logiciels/git/README.md': fiche('{type: aucune}'), 'scripts/git/README.md': fiche('{type: aucune}') });
  assert.ok(problemes.some((p) => p.message.includes('logiciels/git') && p.message.includes('scripts/git')));
});

test('A4 : image absente et « voir_aussi » inconnu sont refusés, avec la ligne', () => {
  const texte = fiche('{type: aucune}', `${GUIDE}\n\n![x](images/01-x.webp)`, 'voir_aussi: [fantome]\n');
  const { problemes } = depot({ 'scripts/essai/README.md': texte });
  assert.ok(problemes.some((p) => p.message.includes('fantome')));
  const image = problemes.find((p) => p.message.includes('01-x.webp'))!;
  assert.equal(texte.split('\n')[image.ligne! - 1], '![x](images/01-x.webp)');
});

test('A4 bis : un exemple dans un bloc de code n’est pas une image', () => {
  const r = lireFiche('scripts', 'essai', fiche('{type: aucune}', `${GUIDE}\n\n\`\`\`md\n![x](images/non.webp)\n\`\`\`\nEt \`![y](images/non.webp)\`.`), []);
  assert.deepEqual(r.problemes, []);
});

test('A5 : sans guide ou sans capture, la fiche est acceptée et « à compléter »', () => {
  assert.deepEqual(lireFiche('scripts', 'essai', fiche('{type: aucune}', '## À quoi ça sert\n\n<!-- à écrire -->'), []).entree!.manques, ['guide', 'captures']);
  assert.deepEqual(lireFiche('scripts', 'essai', fiche('{type: aucune}'), [{ chemin: 'images/00-couverture.webp', taille: 5 }]).entree!.manques, ['captures']);
  const complete = lireFiche('scripts', 'essai', fiche('{type: aucune}', `${GUIDE}\n![Une fenêtre](images/01-a.webp)`), [{ chemin: 'images/01-a.webp', taille: 5 }]).entree!;
  assert.deepEqual(complete.manques, []);
  assert.deepEqual(complete.images, [{ nom: '01-a.webp', legende: 'Une fenêtre' }]);
  assert.deepEqual(lireFiche('modeles-3d', 'essai', fiche('{type: fichiers}', `${GUIDE}\n![a](images/01-a.webp)`), [{ chemin: 'images/01-a.webp', taille: 5 }]).entree!.manques, ['fichiers']);
});

test('A5 bis : un outil qui a son dépôt GitHub est complet grâce au README de ce dépôt', () => {
  assert.deepEqual(lireFiche('mes-outils', 'essai', fiche('{type: github, depot: a/b}', ''), []).entree!.manques, []);
});

test('A6 : l’index généré deux fois est identique, quel que soit l’ordre de lecture', () => {
  const f = { 'logiciels/zebre/README.md': fiche('{type: winget, id: Z.Z}'), 'logiciels/abc/README.md': fiche('{type: winget, id: A.A}'), 'parcours/pc-neuf.md': '---\ntitre: PC\nresume: r\netapes:\n  - titre: Un\n    fiches: [zebre, abc]\n---\n' };
  const a = genererIndex(depot(f).catalogue, README);
  const b = genererIndex(depot(Object.fromEntries(Object.entries(f).reverse())).catalogue, a.get('README.md')!);
  assert.deepEqual([...a], [...b]);
  const w = JSON.parse(a.get('parcours/pc-neuf.winget.json')!);
  assert.deepEqual(w.Sources[0].Packages, [{ PackageIdentifier: 'Z.Z' }, { PackageIdentifier: 'A.A' }]);
});

test('A8 : accents, émojis, apostrophes, deux-points et barres sont conservés', () => {
  const titre = 'L’outil d’Été : « Œuvre » 🎮 | n°1 #tag "x"', resume = "C'est: l'essai - 100 %";
  const texte = composer({ titre, resume, source: { type: 'aucune' }, etiquettes: ['réseau'], voir_aussi: [] }, GUIDE);
  const { catalogue, problemes } = depot({ 'scripts/essai/README.md': texte });
  assert.deepEqual(problemes, []);
  assert.equal(catalogue.entrees[0]!.titre, titre);
  assert.equal(catalogue.entrees[0]!.resume, resume);
  const sortie = genererIndex(catalogue, README);
  assert.equal(JSON.parse(sortie.get('catalogue.json')!).entrees[0].titre, titre);
  assert.ok(sortie.get('README.md')!.includes('🎮 \\| n°1'));
  assert.equal(composer(decouper(texte).donnees as never, decouper(texte).guide), texte);
});

test('Un parcours se range dans Procédures, à sa place alphabétique, avec ses étiquettes', () => {
  const { catalogue } = depot({ 'procedures/abc/README.md': fiche('{type: aucune}'), 'procedures/zed/README.md': fiche('{type: aucune}').replace(/titre: .*/, 'titre: Zed'), 'parcours/abc.md': '---\ntitre: Neuf\nresume: r\netiquettes: [windows, windows]\netapes: [{titre: t, fiches: [abc]}]\n---\n' });
  const l = vues(catalogue);
  assert.equal(new Set(l.map(cleDeVue)).size, 3);
  assert.equal(l.at(-1)!.titre, 'Zed');
  const p = l.find((v) => v.etapes)!;
  assert.deepEqual([p.categorie, p.etiquettes, cleDeVue(p)], ['procedures', ['windows'], 'parcours/abc']);
  assert.equal(chercher(preparer(l), 'neuf windows')[0], p);
});

test('Parcours : fiche inconnue, doublon et parcours vide sont refusés', () => {
  const p = (e: string) => depot({ 'scripts/a/README.md': fiche('{type: aucune}'), 'parcours/x.md': `---\ntitre: X\nresume: r\netapes: ${e}\n---\n` }).problemes.map((q) => q.message).join();
  assert.match(p('[{titre: t, fiches: [zzz]}]'), /inconnue/);
  assert.match(p('[{titre: t, fiches: [a, a]}]'), /deux fois/);
  assert.match(p('[]'), /au moins une/);
  assert.equal(p('[{titre: t, fiches: [a]}]'), '');
});

test('Un logiciel winget ou un site peut pointer vers son dépôt : fiche complète sans guide', () => {
  for (const s of ['{type: winget, id: Git.Git, depot: git/git}', '{type: lien, url: "https://exemple.fr", depot: a/b}']) {
    const e = lireFiche('logiciels', 'essai', fiche(s, ''), []).entree!;
    assert.deepEqual(e.manques, [], s);
    assert.equal(depotDe((decouper(composer(e, '')).donnees as { source: Source }).source), depotDe(e.source));
  }
  assert.equal(lireFiche('logiciels', 'essai', fiche('{type: winget, id: Git.Git, depot: "a b"}'), []).entree, undefined);
});

test('Une liste, une note ou un site se suffisent sans capture ; une procédure non', () => {
  assert.deepEqual(lireFiche('listes', 'mots', fiche('{type: aucune}', '- un mot'), []).entree!.manques, []);
  assert.deepEqual(lireFiche('listes', 'mots', fiche('{type: aucune}', ''), []).entree!.manques, ['texte']);
  assert.deepEqual(lireFiche('sites', 'site', fiche('{type: lien, url: "https://exemple.fr"}', ''), []).entree!.manques, []);
  assert.deepEqual(lireFiche('recettes', 'tarte', fiche('{type: aucune}', 'Four à 180.'), []).entree!.manques, []);
  assert.deepEqual(lireFiche('procedures', 'x', fiche('{type: aucune}', 'Court.'), []).entree!.manques, ['guide', 'captures']);
});

test('Salles : choix écrit, sujet reconnu, repli sur la catégorie, nom inconnu refusé, une image par salle', () => {
  const e = (plus: object) => ({ categorie: 'logiciels' as const, titre: 'Essai', resume: 'Un essai.', etiquettes: [] as string[], ...plus });
  assert.equal(salleDe(e({})), 'logiciels');
  assert.equal(salleDe(e({ etiquettes: ['réseau', 'VPN'] })), 'reseau');
  assert.equal(salleDe(e({ etiquettes: ['jeu'], salle: 'cuisine' })), 'cuisine');
  assert.equal(salleDe(e({ etiquettes: ['mot de passe'] })), 'securite');
  assert.equal(salleDe(e({ categorie: 'modeles-3d', etiquettes: ['impression 3D'] })), 'modeles-3d');
  assert.equal(lireFiche('logiciels', 'essai', fiche('{type: aucune}', GUIDE, 'salle: piscine\n'), []).entree, undefined);
  const lu = lireFiche('logiciels', 'essai', fiche('{type: aucune}', GUIDE, 'salle: jeux\n'), []).entree!;
  assert.equal(decouper(composer(lu, 'x')).donnees.salle, 'jeux');
  for (const s of LISTE_SALLES) assert.ok(existsSync(new URL(`../app/src/images/salles/${s}.png`, import.meta.url)), s);
});
