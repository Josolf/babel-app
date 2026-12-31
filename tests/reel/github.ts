/** Essai complet sur le vrai GitHub, dans un dépôt jetable : node tests/reel/github.ts proprietaire/nom-test */
import assert from 'node:assert/strict';
import { execSync } from 'node:child_process';
import { examiner } from '../../app/src/coeur/amorce.ts';
import { charger } from '../../app/src/coeur/depot.ts';
import { changerEtat, Conflit, enregistrer, supprimer, type Fiche } from '../../app/src/coeur/operations.ts';
import type { PontApi } from '../../app/src/coeur/pont.ts';

const depot = process.argv[2] ?? '';
if (!depot.endsWith('-test')) throw new Error('Donner un dépôt jetable, dont le nom finit par -test.');
const jeton = execSync('gh auth token').toString().trim();
const appel = (m: string, c: string, corps?: unknown, accept = 'application/vnd.github+json') => fetch(`https://api.github.com/${c}`, {
  method: m, headers: { Authorization: `Bearer ${jeton}`, Accept: accept, 'User-Agent': 'babel-app' }, ...(corps ? { body: JSON.stringify(corps) } : {}) });
const pont: PontApi = {
  async api(m, c, corps) { const r = await appel(m, c, corps); return { statut: r.status, corps: await r.json().catch(() => null), hors_ligne: false, date: 0 }; },
  async texte(sha) { return (await appel('GET', `repos/${depot}/git/blobs/${sha}`, undefined, 'application/vnd.github.raw+json')).text(); },
};
const etat = await examiner(pont, depot);
console.log('état du dépôt :', etat);
if (etat !== 'babel') throw new Error('Ce dépôt doit déjà contenir une bibliothèque en clair : y copier « exemple/ ».');
const guide = 'Un guide assez long pour être un vrai guide, avec tout ce qu’il faut savoir. '.repeat(3);
const base: Fiche = { id: 'essai-reel', categorie: 'scripts', guide: `${guide}\n\n![Un point](images/01-point.gif)`, fichiers: [],
  images: [{ nom: '01-point.gif', taille: 42, base64: 'R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7' }],
  entete: { titre: 'Essai réel « é » 🎮', resume: 'Fiche d’essai.', etiquettes: ['essai'], etat: 'actif', source: { type: 'aucune' }, partage: 'prive', voir_aussi: [] } };
const e = { id: base.id, categorie: base.categorie, titre: base.entete.titre };
let s = await enregistrer(pont, depot, base);
const sha = s!.arbre.get('scripts/essai-reel/README.md')!.sha;
assert.deepEqual(s!.catalogue.entrees.find((x) => x.id === base.id)!.manques, []);
console.log('créée');
s = await enregistrer(pont, depot, { ...base, depart: { categorie: 'scripts', sha }, entete: { ...base.entete, resume: 'Modifiée.' } });
await assert.rejects(enregistrer(pont, depot, { ...base, depart: { categorie: 'scripts', sha } }), (x) => x instanceof Conflit);
console.log('modifiée, conflit détecté');
// Deux envois en même temps : aucun ne doit être perdu.
await Promise.all(['a', 'b'].map((n) => enregistrer(pont, depot, { ...base, id: `parallele-${n}`, entete: { ...base.entete, titre: `Parallèle ${n}` } })));
s = await charger(pont, depot);
assert.ok(['parallele-a', 'parallele-b'].every((n) => s!.catalogue.entrees.some((x) => x.id === n)));
console.log('deux envois simultanés gardés');
await changerEtat(pont, depot, e, 'archive');
await supprimer(pont, depot, e, e.titre);
for (const n of ['a', 'b']) await supprimer(pont, depot, { id: `parallele-${n}`, categorie: 'scripts', titre: `Parallèle ${n}` }, `Parallèle ${n}`);
console.log('archivée, supprimées. Tout est bon.');
