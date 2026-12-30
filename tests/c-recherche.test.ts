import assert from 'node:assert/strict';
import { test } from 'node:test';
import { chercher, identifiant, preparer } from '../noyau/recherche.ts';
import type { Entree } from '../noyau/types.ts';

const e = (id: string, titre: string, resume: string, etiquettes: string[] = [], plus: Partial<Entree> = {}): Entree =>
  ({ id, titre, resume, etiquettes, categorie: 'logiciels', etat: 'actif', source: { type: 'aucune' }, partage: 'prive', voir_aussi: [], images: [], fichiers: [], liens: [], manques: [], ...plus });
const fiches = [e('bitwarden', 'Bitwarden', 'Coffre à mots de passe', ['sécurité']), e('veilleuse', 'Veilleuse', 'Jouer depuis le canapé', ['jeu', 'télé']), e('git', 'Git', 'Suivi de versions', ['code']),
  e('calibre', 'calibre', 'Bibliothèque de livres numériques', ['lecture']), e('decoupe', 'Outil de découpe', 'Couper des cartes', ['yugioh', 'impression-3d'])];
const premiers = (r: string) => chercher(preparer(fiches), r).slice(0, 3).map((x) => x.id);

test('C1 : sans accent, avec une faute légère, par étiquette', () => {
  for (const [r, id] of [['decoupe', 'decoupe'], ['DÉCOUPE', 'decoupe'], ['bitwarde', 'bitwarden'], ['bitwraden', 'bitwarden'], ['veileuse', 'veilleuse'], ['tele', 'veilleuse'], ['securite', 'bitwarden'], ['impression', 'decoupe'], ['livres', 'calibre'], ['mots passe', 'bitwarden'], ['calbire', 'calibre']] as const)
    assert.ok(premiers(r).includes(id), `${r} → ${premiers(r)}`);
  assert.deepEqual(premiers('introuvablexyz'), []);
  assert.equal(chercher(preparer(fiches), '').length, 5);
});

test('D6 : moins de 100 ms sur 500 fiches', () => {
  const index = preparer(Array.from({ length: 500 }, (_, i) => e(`f-${i}`, `Logiciel numéro ${i}`, 'Un résumé assez long pour ressembler à une vraie fiche de la bibliothèque', ['un', 'deux', 'trois'])));
  chercher(index, 'chauffe');
  const t = performance.now();
  for (let i = 0; i < 10; i++) chercher(index, 'logicel numero resume');
  const ms = (performance.now() - t) / 10;
  assert.ok(ms < 100, `${ms} ms`);
});

test('Identifiants tirés du titre', () => {
  assert.equal(identifiant('L’Œuvre d’été : n°1 !'), 'l-oeuvre-d-ete-n-1');
});
