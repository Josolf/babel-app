import assert from 'node:assert/strict';
import { test } from 'node:test';
import { amorcer, examiner } from '../app/src/coeur/amorce.ts';
import { charger, empreinte } from '../app/src/coeur/depot.ts';
import { FauxGithub } from '../app/src/coeur/faux-github.ts';
import { changerEtat, Conflit, enregistrer, placer, Refus, supprimer, type Fiche } from '../app/src/coeur/operations.ts';
import { demander, Souci } from '../app/src/coeur/pont.ts';
import { nettoyerRelease, garantirRelease } from '../app/src/coeur/releases.ts';
import { CATEGORIES } from '../noyau/types.ts';
import { FICHIER_CATEGORIES, infosCategorie, listeCategories } from '../noyau/categories.ts';
import { genererIndex } from '../noyau/index.ts';
import { cheminFiche, cheminParcours } from '../noyau/rattraper.ts';
import { lireDepot } from '../noyau/depot.ts';

const D = 'camille/babel';
const GUIDE = 'Un guide assez long pour être un vrai guide, avec ce qu’il faut savoir. '.repeat(3);
const f = (id: string, titre: string, plus = '', guide = GUIDE) => `---\ntitre: ${titre}\nresume: Résumé de ${titre}.\nsource:\n  type: aucune\n${plus}---\n\n${guide}\n`;
const SOURCES = {
  'logiciels/git/README.md': f('git', 'Git'),
  'logiciels/vlc/README.md': f('vlc', 'VLC', 'voir_aussi:\n  - git\n'),
  'parcours/pc-neuf.md': '---\ntitre: PC neuf\nresume: Tout.\netapes:\n  - titre: Bases\n    fiches: [git, vlc]\n---\n\nTexte.\n',
};
async function depart(plus: Record<string, string> = {}) {
  const tous: Record<string, string> = { ...SOURCES, ...plus };
  const { catalogue, problemes } = lireDepot(Object.entries(tous).map(([chemin, t]) => ({ chemin, taille: t.length })), (c) => tous[c]!);
  assert.deepEqual(problemes, []);
  const empreintes = Object.fromEntries(await Promise.all(Object.entries(tous).filter(([c]) => c.endsWith('.md')).map(async ([c, t]) => [c, await empreinte(t)])));
  const index = genererIndex({ ...catalogue, empreintes }, '# Babel\n<!-- index:debut -->\n<!-- index:fin -->\n');
  return FauxGithub.avec({ ...tous, ...Object.fromEntries(index) });
}
const nouvelle = (plus: Partial<Fiche> = {}): Fiche => ({
  id: 'essai', categorie: 'scripts', guide: GUIDE, images: [], fichiers: [],
  entete: { titre: 'Essai', resume: 'Un essai.', etiquettes: ['a'], etat: 'actif', source: { type: 'aucune' }, partage: 'prive', voir_aussi: [] }, ...plus,
});
/** Le dépôt obtenu doit être exactement celui que `npm run index` aurait produit. */
function coherent(g: FauxGithub) {
  const { catalogue, problemes } = lireDepot([...g.fichiers].map(([chemin, s]) => ({ chemin, taille: g.blobs.get(s)!.length })), (c) => g.lire(c)!);
  assert.deepEqual(problemes, []);
  const chemins = [...catalogue.entrees.map(cheminFiche), ...catalogue.parcours.map(cheminParcours), ...(catalogue.categories ? [FICHIER_CATEGORIES] : [])];
  const empreintes = Object.fromEntries(chemins.map((c) => [c, g.fichiers.get(c)!]));
  for (const [c, t] of genererIndex({ ...catalogue, empreintes }, g.lire('README.md')!)) assert.equal(g.lire(c), t, `${c} n'est pas à jour`);
}
const depuis = async (g: FauxGithub, categorie: 'logiciels' | 'scripts', id: string, titre: string, plus: Partial<Fiche> = {}) =>
  nouvelle({ id, categorie, entete: { ...nouvelle().entete, titre }, depart: { categorie, sha: g.fichiers.get(`${categorie}/${id}/README.md`)! }, ...plus });

test('E1 : créer, modifier, archiver, supprimer : un commit par action, index à jour', async () => {
  const g = await depart();
  const s = await enregistrer(g, D, nouvelle({ images: [{ nom: '01-a.webp', taille: 3, base64: btoa('img') }], guide: `${GUIDE}\n![Une capture](images/01-a.webp)`, parcours: { id: 'pc-neuf', etape: 'Bases' } }));
  assert.deepEqual(s!.catalogue.entrees.find((e) => e.id === 'essai')!.manques, []);
  assert.match(g.lire('parcours/pc-neuf.md')!, /- essai/);
  coherent(g);
  const image = g.fichiers.get('scripts/essai/images/01-a.webp')!;
  await enregistrer(g, D, await depuis(g, 'scripts', 'essai', 'Essai 2', { images: [{ nom: '02-b.webp', taille: 3, sha: image }], parcours: null }));
  assert.equal(g.fichiers.get('scripts/essai/images/02-b.webp'), image, 'image renommée sans être renvoyée');
  assert.equal(g.fichiers.has('scripts/essai/images/01-a.webp'), false);
  assert.doesNotMatch(g.lire('parcours/pc-neuf.md')!, /essai/);
  coherent(g);
  const e = { id: 'essai', categorie: 'scripts', titre: 'Essai 2' } as const;
  await changerEtat(g, D, e, 'archive'); coherent(g);
  assert.match(g.lire('scripts/essai/README.md')!, /etat: archive/);
  await supprimer(g, D, e, 'Essai 2'); coherent(g);
  assert.equal([...g.fichiers.keys()].some((c) => c.includes('essai')), false);
  assert.deepEqual(g.messages, ['Suppression : Essai 2', 'Archivage : Essai 2', 'Modification : Essai 2', 'Ajout : Essai', 'Départ']);
});

test('E1 bis : supprimer nettoie les « voir aussi » et les parcours, mais refuse de casser un guide', async () => {
  const g = await depart();
  await supprimer(g, D, { id: 'git', categorie: 'logiciels', titre: 'Git' }, 'Git');
  assert.doesNotMatch(g.lire('logiciels/vlc/README.md')!, /voir_aussi/);
  coherent(g);
  const h = await depart({ 'scripts/lie/README.md': f('lie', 'Lié', '', `${GUIDE} [Git](../../logiciels/git/README.md)`) });
  await assert.rejects(supprimer(h, D, { id: 'git', categorie: 'logiciels', titre: 'Git' }, 'Git'), /« Lié »/);
  await assert.rejects(enregistrer(h, D, { ...await depuis(h, 'logiciels', 'git', 'Git'), categorie: 'scripts' }), /catégorie/);
  assert.equal(h.messages.length, 1);
});

test('E1 ter : changer de catégorie déplace tout le dossier', async () => {
  const g = await depart();
  await enregistrer(g, D, { ...await depuis(g, 'logiciels', 'vlc', 'VLC'), categorie: 'scripts' });
  assert.ok(g.fichiers.has('scripts/vlc/README.md') && !g.fichiers.has('logiciels/vlc/README.md'));
  coherent(g);
});

test('E3 : réseau coupé pendant l’envoi : le dépôt est inchangé, puis un nouvel essai passe', async () => {
  for (const etape of ['git/blobs', 'git/trees', 'git/commits', 'git/refs/heads/main']) {
    const g = await depart(); const avant = g.tete;
    g.avant = (m, c) => { if (m !== 'GET' && c.endsWith(etape)) throw { genre: 'hors_ligne', message: 'coupé' }; };
    const fiche = nouvelle({ images: [{ nom: '01-a.webp', taille: 3, base64: btoa('img') }] });
    await assert.rejects(enregistrer(g, D, fiche), (e: any) => e.genre === 'hors_ligne');
    assert.equal(g.tete, avant, etape);
    g.avant = () => {};
    await enregistrer(g, D, fiche); coherent(g);
  }
  const g = await depart();
  g.avant = (m, c) => (c.endsWith('ref/heads/main') && m === 'GET' ? { statut: 200, corps: { object: { sha: 'vieux' } }, hors_ligne: true, date: 0 } : undefined);
  await assert.rejects(enregistrer(g, D, nouvelle()), /connexion/, 'on ne publie jamais à partir du cache');
});

test('E4 : la même fiche modifiée ailleurs n’est pas écrasée', async () => {
  const g = await depart();
  const mienne = await depuis(g, 'logiciels', 'git', 'Git à moi');
  await g.ailleurs({ 'logiciels/git/README.md': f('git', 'Git à eux') });
  await assert.rejects(enregistrer(g, D, mienne), (e: any) => e instanceof Conflit && e.leur.includes('Git à eux'));
  assert.match(g.lire('logiciels/git/README.md')!, /Git à eux/);
});

test('E5 : une autre fiche modifiée pendant l’envoi : tout est gardé', async () => {
  const g = await depart();
  let fois = 0;
  g.avant = async (m, c) => { if (m === 'PATCH' && c.endsWith('main') && fois++ === 0) await g.ailleurs({ 'docs/note.md': 'x' }); };
  await enregistrer(g, D, nouvelle());
  assert.equal(g.lire('docs/note.md'), 'x');
  assert.equal(fois, 2); coherent(g);
  assert.deepEqual(g.messages.slice(0, 2), ['Ajout : Essai', 'Ailleurs']);
});

test('E8 : la suppression exige le nom exact', async () => {
  const g = await depart();
  for (const nom of ['', 'git', 'Gi']) await assert.rejects(supprimer(g, D, { id: 'git', categorie: 'logiciels', titre: 'Git' }, nom), /nom/);
  assert.equal(g.messages.length, 1);
});

test('Un secret, un doublon ou une erreur bloque avant tout envoi', async () => {
  const g = await depart();
  await assert.rejects(enregistrer(g, D, nouvelle({ guide: 'mot de ' + 'passe : Tr0ub4dor' })), (e: any) => e instanceof Refus);
  await assert.rejects(enregistrer(g, D, nouvelle({ id: 'git', categorie: 'logiciels' })), /déjà/);
  await assert.rejects(enregistrer(g, D, nouvelle({ guide: '![x](images/rien.webp)' })), /introuvable/);
  assert.equal(g.journal.some((l) => l.startsWith('POST')), false);
});

test('Un parcours ne peut pas devenir vide', () => {
  const t = '---\ntitre: X\nresume: r\netapes:\n  - titre: Un\n    fiches: [a]\n---\n\nTexte.\n';
  assert.match(placer(t, 'b', 'Deux'), /titre: Deux\n {4}fiches:\n {6}- b/);
  assert.match(placer(t, 'b', 'Un'), /- a\n {6}- b/);
  assert.match(placer(t, 'b', null), /Texte\.\n$/);
});

test('Releases : créée une fois, nettoyée quand plus rien ne sert', async () => {
  const g = await depart();
  const r = await garantirRelease(g, D, 'essai', 'Essai', '');
  assert.equal((await garantirRelease(g, D, 'essai', 'Essai', '')).id, r.id);
  g.releases[0]!.assets.push({ id: 91, name: 'a.zip', size: 1, digest: '' }, { id: 92, name: 'b.zip', size: 1, digest: '' });
  await nettoyerRelease(g, D, 'essai', [{ nom: 'a.zip', release: 'essai', taille: 1, sha256: '' }]);
  assert.deepEqual(g.releases[0]!.assets.map((a) => a.name), ['a.zip']);
  await nettoyerRelease(g, D, 'essai', []);
  assert.equal(g.releases.length, 0);
});

test('D4 : trois messages différents pour jeton expiré, refus et limite', async () => {
  const g = await depart(); const messages = new Set<string>();
  for (const [statut, plus, genre] of [[401, {}, 'jeton'], [403, {}, 'refuse'], [403, { reste: 0, reprise: 1_800_000_000 }, 'limite'], [404, {}, 'introuvable']] as const) {
    g.avant = () => ({ statut, corps: {}, hors_ligne: false, date: 0, ...plus });
    await assert.rejects(demander(g, 'GET', 'repos/a/b'), (e: any) => { messages.add(e.message); return e instanceof Souci && e.genre === genre; });
  }
  assert.equal(messages.size, 4);
});

test('Lecture : le catalogue vient en une seule demande', async () => {
  const g = await depart();
  const s = await charger(g, D);
  assert.equal(g.journal.length, 1);
  assert.equal(s.catalogue.entrees.length, 2);
  assert.equal(await empreinte('hello\n'), 'ce013625030ba8dba906f756967f9e9ca394464a');
});

test('Créer son propre Babel : seulement dans un dépôt vide', async () => {
  const g = await FauxGithub.avec({ 'README.md': '# Mon dépôt\n' }, 'alice/babel');
  assert.equal(await examiner(g, 'alice/babel'), 'vide');
  const s = await amorcer(g, 'alice/babel');
  assert.equal(s.catalogue.entrees.length, 0); coherent(g);
  await enregistrer(g, 'alice/babel', nouvelle()); coherent(g);
  assert.equal(await examiner(g, 'alice/babel'), 'babel');
  await assert.rejects(amorcer(g, 'alice/babel'), /déjà/);
  const autre = await FauxGithub.avec({ 'README.md': 'x', 'src/main.c': 'x' }, 'alice/projet');
  await assert.rejects(amorcer(autre, 'alice/projet'), /déjà/);
  assert.equal(autre.messages.length, 1);
});

test('Page ajoutée, modifiée ou supprimée à la main sur GitHub : visible dès l’ouverture, puis reprise dans l’index', async () => {
  const g = await depart();
  await g.ailleurs({ 'procedures/a-la-main/README.md': f('a-la-main', 'À la main'), 'logiciels/git/README.md': f('git', 'Git renommé'), 'parcours/neuf.md': SOURCES['parcours/pc-neuf.md'].replace('PC neuf', 'Tout neuf') });
  let i = await charger(g, D);
  assert.deepEqual(i.catalogue.entrees.map((e) => e.titre).sort(), ['Git renommé', 'VLC', 'À la main'].sort());
  assert.equal(i.catalogue.parcours.length, 2);
  assert.deepEqual(i.illisibles, []);
  // La première publication depuis l'app remet tout l'index d'accord.
  await enregistrer(g, D, nouvelle());
  coherent(g);
  assert.match(g.lire('README.md')!, /À la main/); assert.match(g.lire('README.md')!, /Git renommé/);
  g.fichiers.delete('procedures/a-la-main/README.md');
  i = await charger(g, D);
  assert.ok(!i.catalogue.entrees.some((e) => e.id === 'a-la-main'));
});

test('Page écrite à la main avec une erreur : signalée, et l’ancienne version reste affichée', async () => {
  const g = await depart();
  await g.ailleurs({ 'scripts/brouillon/README.md': '# Sans en-tête\n', 'logiciels/git/README.md': '---\ntitre: Git\n---\n\nCassé.\n', 'scripts/vlc/README.md': f('vlc', 'Doublon') });
  const i = await charger(g, D);
  assert.deepEqual(i.catalogue.entrees.map((e) => e.titre).sort(), ['Git', 'VLC']);
  assert.deepEqual(i.illisibles.map((x) => x.chemin), ['logiciels/git/README.md', 'scripts/brouillon/README.md', 'scripts/vlc/README.md']);
  // Rien d'autre que les pages changées n'est relu.
  const h = await depart(), lus: string[] = [], texte = h.texte.bind(h);
  h.texte = (sha: string) => { lus.push(sha); return texte(sha); };
  await charger(h, D);
  assert.equal(lus.length, 1);
});

test('Nouvelle catégorie : un dossier créé sur GitHub suffit, nommé ou non dans categories.yaml', async () => {
  const g = await depart();
  await g.ailleurs({ 'jeux-video/doom/README.md': f('doom', 'Doom'), 'app/src/README.md': '# Pas une fiche', 'docs/x/README.md': 'rien', '.github/x/README.md': 'rien' });
  let i = await charger(g, D);
  assert.deepEqual(i.illisibles, []);
  assert.deepEqual(listeCategories(i.catalogue).slice(Object.keys(CATEGORIES).length), ['jeux-video']);
  assert.equal(infosCategorie('jeux-video', i.catalogue).nom, 'Jeux video');
  await g.ailleurs({ 'categories.yaml': 'jeux-video: { nom: Jeux vidéo, phrase: À finir un jour. }\nrecettes: Recettes\n' });
  i = await charger(g, D);
  assert.deepEqual(infosCategorie('jeux-video', i.catalogue), { nom: 'Jeux vidéo', phrase: 'À finir un jour' });
  assert.deepEqual(listeCategories(i.catalogue).slice(Object.keys(CATEGORIES).length), ['jeux-video', 'recettes']);
  await enregistrer(g, D, nouvelle());
  coherent(g);
  assert.match(g.lire('README.md')!, /\[Jeux vidéo\]\(jeux-video\/README\.md\)/);
  assert.match(g.lire('jeux-video/README.md')!, /Doom/);
  // Un dossier mal nommé est signalé, au lieu d'être ignoré en silence.
  await g.ailleurs({ 'Été/plage/README.md': f('plage', 'Plage') });
  assert.match((await charger(g, D)).illisibles[0]!.message, /minuscules sans accent/);
});

test('Nouvelle catégorie : créée depuis l’app avec sa fiche, sa page disparaît avec elle', async () => {
  const g = await depart();
  await enregistrer(g, D, nouvelle({ id: 'tarte', categorie: 'recettes', nouvelleCategorie: { nom: 'Recettes', phrase: 'Pour le dimanche.' } }));
  coherent(g);
  assert.equal(infosCategorie('recettes', (await charger(g, D)).catalogue).phrase, 'Pour le dimanche');
  await g.ailleurs({ 'categories.yaml': '{}\n' });
  await supprimer(g, D, { id: 'tarte', categorie: 'recettes', titre: 'Essai' }, 'Essai');
  assert.equal(g.lire('recettes/README.md'), undefined);
  coherent(g);
});
