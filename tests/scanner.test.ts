import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deflateRawSync } from 'node:zlib';
import { lireZip, scannerFichier } from '../noyau/scanner.ts';

function zip(nom: string, contenu: string): Buffer {
  const n = Buffer.from(nom), brut = Buffer.from(contenu), d = deflateRawSync(brut);
  const local = Buffer.alloc(30); local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(8, 8); local.writeUInt32LE(d.length, 18); local.writeUInt32LE(brut.length, 22); local.writeUInt16LE(n.length, 26);
  const central = Buffer.alloc(46); central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(8, 10); central.writeUInt32LE(d.length, 20); central.writeUInt32LE(brut.length, 24); central.writeUInt16LE(n.length, 28);
  const debut = 30 + n.length + d.length, fin = Buffer.alloc(22); fin.writeUInt32LE(0x06054b50, 0); fin.writeUInt16LE(1, 8); fin.writeUInt16LE(1, 10); fin.writeUInt32LE(46 + n.length, 12); fin.writeUInt32LE(debut, 16);
  return Buffer.concat([local, n, d, central, n, fin]);
}

test('le scanner regarde aussi dans les archives', () => {
  const a = zip('dossier/notes.txt', `jeton ${'gh' + 'p_'}${'a'.repeat(36)}`);
  assert.equal(lireZip(a)[0]!.nom, 'dossier/notes.txt');
  const p = scannerFichier('outil.zip', a);
  assert.equal(p[0]!.niveau, 'erreur'); assert.match(p[0]!.chemin, /outil\.zip!\/dossier\/notes\.txt/);
});

test('le scanner refuse les fichiers de secrets et accepte un modèle vide', () => {
  assert.equal(scannerFichier('x/.env', Buffer.from('A=1')).length, 1);
  assert.equal(scannerFichier('x/.env.example', Buffer.from('CLE=')).length, 0);
  assert.equal(scannerFichier('signing/debug.keystore', Buffer.from([0, 1])).length, 1);
});

test('le scanner voit un nom de compte dans un programme', () => {
  assert.equal(scannerFichier('a.exe', Buffer.concat([Buffer.from([0, 0]), Buffer.from('C:\\Users\\' + 'jeanne\\x')])).length, 1);
});
