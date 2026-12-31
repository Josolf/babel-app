import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { deflateRawSync, deflateSync } from 'node:zlib';
import { examiner, memoire, nettoyerImage } from '../noyau/examiner.ts';
import { scanner } from '../noyau/scanner.ts';

const messages = async (nom: string, o: Uint8Array | string) => (await examiner(nom, memoire(typeof o === 'string' ? Buffer.from(o) : o))).problemes.map((p) => p.message);
type Dedans = [nom: string, contenu: string | Buffer, options?: { chiffre?: boolean; annonce?: number }];
export function zip(...fichiers: Dedans[]): Buffer {
  const locaux: Buffer[] = [], centraux: Buffer[] = []; let p = 0;
  for (const [nom, contenu, o] of fichiers) {
    const n = Buffer.from(nom), brut = Buffer.from(contenu), d = deflateRawSync(brut), local = Buffer.alloc(30), c = Buffer.alloc(46);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(8, 8); local.writeUInt16LE(n.length, 26);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(o?.chiffre ? 1 : 0, 8); c.writeUInt16LE(8, 10); c.writeUInt32LE(d.length, 20); c.writeUInt32LE(o?.annonce ?? brut.length, 24); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(p, 42);
    locaux.push(local, n, d); centraux.push(c, n); p += 30 + n.length + d.length;
  }
  const table = Buffer.concat(centraux), fin = Buffer.alloc(22); fin.writeUInt32LE(0x06054b50, 0); fin.writeUInt16LE(fichiers.length, 10); fin.writeUInt32LE(table.length, 12); fin.writeUInt32LE(p, 16);
  return Buffer.concat([...locaux, table, fin]);
}
/** Un bloc EXIF avec une position, un auteur, un numéro de série et une orientation. */
function exif(sens = 6): Buffer {
  const b = Buffer.alloc(200); b.write('MM\0*', 0, 'latin1'); b.writeUInt32BE(8, 4); b.writeUInt16BE(4, 8);
  const e = (p: number, nom: number, type: number, n: number, v: number) => { b.writeUInt16BE(nom, p); b.writeUInt16BE(type, p + 2); b.writeUInt32BE(n, p + 4); b.writeUInt32BE(v, p + 8); };
  e(10, 0x0112, 3, 1, sens << 16); e(22, 0x013b, 2, 6, 150); e(34, 0x8769, 4, 1, 80); e(46, 0x8825, 4, 1, 110);
  b.writeUInt16BE(1, 80); e(82, 0xa431, 2, 8, 160); b.writeUInt16BE(1, 110); e(112, 2, 5, 3, 170); return b;
}
const bloc = (m: number, d: Buffer) => { const t = Buffer.alloc(4); t[0] = 0xff; t[1] = m; t.writeUInt16BE(d.length + 2, 2); return Buffer.concat([t, d]); };
const IMAGE = Buffer.from([0xff, 0xda, 0, 2, 1, 2, 3, 0xff, 0xd9]);
const jpeg = (...blocs: Buffer[]) => Buffer.concat([Buffer.from([0xff, 0xd8]), ...blocs, IMAGE]);
const morceauPng = (nom: string, d: Buffer) => { const t = Buffer.alloc(8); t.writeUInt32BE(d.length, 0); t.write(nom, 4); return Buffer.concat([t, d, Buffer.alloc(4)]); };
const png = (...m: Buffer[]) => Buffer.concat([Buffer.from('\x89PNG\r\n\x1a\n', 'latin1'), morceauPng('IHDR', Buffer.alloc(13)), ...m, morceauPng('IDAT', Buffer.from([1, 2, 3])), morceauPng('IEND', Buffer.alloc(0))]);
const morceauWebp = (nom: string, d: Buffer) => { const t = Buffer.alloc(8); t.write(nom, 0); t.writeUInt32LE(d.length, 4); return Buffer.concat([t, d, Buffer.alloc(d.length & 1)]); };
const webp = (...m: Buffer[]) => { const c = Buffer.concat([Buffer.from('WEBP'), ...m]), t = Buffer.alloc(8); t.write('RIFF', 0); t.writeUInt32LE(c.length, 4); return Buffer.concat([t, c]); };

test('P3 : le scanner regarde aussi dans les archives, et dans leurs archives', async () => {
  const jeton = `jeton ${'gh' + 'p_'}${'a'.repeat(36)}`, dedans = zip(['dossier/notes.txt', jeton]);
  const { problemes } = await examiner('outil.zip', memoire(zip(['sous.zip', dedans], ['x/.env', 'A=1'])));
  assert.deepEqual(problemes.map((p) => [p.niveau, p.chemin]), [['erreur', 'outil.zip!/sous.zip!/dossier/notes.txt'], ['erreur', 'outil.zip!/x/.env']]);
});
test('P3 : les fichiers de secrets sont refusés, un modèle vide accepté', async () => {
  assert.equal((await messages('x/.env', 'A=1')).length, 1);
  assert.equal((await messages('x/.env.example', 'CLE=')).length, 0);
  assert.equal((await messages('signing/debug.keystore', Buffer.from([0, 1]))).length, 1);
});
test('P3 : le nom du compte dans un programme', async () => {
  assert.equal((await messages('a.exe', Buffer.concat([Buffer.from([0, 0]), Buffer.from('C:\\Users\\' + 'jeanne\\x')]))).length, 1);
});
test("P3 : position, auteur et numéro de série d'une photo", async () => {
  const attendu = ['position GPS', "nom de l'auteur", "numéro de série de l'appareil photo"].sort();
  assert.deepEqual((await messages('a.jpg', jpeg(bloc(0xe1, Buffer.concat([Buffer.from('Exif\0\0'), exif()]))))).sort(), attendu);
  assert.deepEqual((await messages('a.png', png(morceauPng('eXIf', exif())))).sort(), attendu);
  assert.deepEqual((await messages('a.webp', webp(morceauWebp('VP8X', Buffer.alloc(10)), morceauWebp('EXIF', exif())))).sort(), attendu);
  assert.deepEqual(await messages('a.jpg', jpeg(bloc(0xe0, Buffer.from('JFIF\0')))), []);
});
test('P3 : le nettoyage retire tout, garde les pixels et le sens de la photo', async () => {
  const j = nettoyerImage(jpeg(bloc(0xe0, Buffer.from('JFIF\0')), bloc(0xe1, Buffer.concat([Buffer.from('Exif\0\0'), exif(6)])), bloc(0xfe, Buffer.from('note'))))!;
  assert.deepEqual(await messages('a.jpg', j), []); assert.ok(Buffer.from(j).subarray(-IMAGE.length).equals(IMAGE)); assert.ok(!Buffer.from(j).includes('note'));
  const o = Buffer.from(j).indexOf('Exif\0\0'); assert.equal(j[o + 6 + 19], 6, "l'orientation est gardée");
  assert.deepEqual(Buffer.from(nettoyerImage(png(morceauPng('eXIf', exif()), morceauPng('tEXt', Buffer.from('Author\0Jeanne'))))!), png());
  const w = Buffer.from(nettoyerImage(webp(morceauWebp('VP8X', Buffer.from([0x0c, 0, 0, 0, 1, 0, 0, 1, 0, 0])), morceauWebp('VP8 ', Buffer.from([1, 2, 3])), morceauWebp('EXIF', exif())))!);
  assert.equal(w[20], 0); assert.equal(w.readUInt32LE(4), w.length - 8); assert.ok(!w.includes('EXIF'));
  assert.equal(nettoyerImage(png()), null);
});
test("P3 : l'auteur d'un PDF, écrit de quatre façons", async () => {
  const pdf = (s: string | Buffer) => Buffer.concat([Buffer.from('%PDF-1.7\n'), Buffer.from(s as string)]), dit = ['nom de personne ou de société : Jeanne Dupont'];
  assert.deepEqual(await messages('a.pdf', pdf('1 0 obj << /Author (Jeanne Dupont) >>')), dit);
  assert.deepEqual(await messages('a.pdf', pdf(`<< /Author <FEFF${Buffer.from('Jeanne Dupont', 'utf16le').swap16().toString('hex')}> >>`)), dit);
  const z = deflateSync('5 0 << /Author (Jeanne Dupont) >>');
  assert.deepEqual(await messages('a.pdf', pdf(Buffer.concat([Buffer.from('4 0 obj\n<< /Type /ObjStm /Filter /FlateDecode >>\nstream\r\n'), z, Buffer.from('\nendstream')]))), dit);
  assert.deepEqual(await messages('a.pdf', pdf('<x:xmpmeta><dc:creator><rdf:Seq><rdf:li>Jeanne Dupont</rdf:li></rdf:Seq></dc:creator></x:xmpmeta>')), dit);
  assert.deepEqual(await messages('a.pdf', pdf('<< /Author () /Producer (Word) >>')), []);
});
test("P3 : l'auteur d'un document de bureau et d'un modèle 3D", async () => {
  const dit = ['nom de personne ou de société : Jeanne Dupont'];
  assert.deepEqual(await messages('a.docx', zip(['docProps/core.xml', '<dc:creator>Jeanne Dupont</dc:creator><cp:lastModifiedBy>Jeanne Dupont</cp:lastModifiedBy>'])), dit);
  assert.deepEqual(await messages('a.docx', zip(['word/comments.xml', '<w:comment w:author="Jeanne Dupont">'])), dit);
  assert.deepEqual(await messages('a.3mf', zip(['3D/3dmodel.model', '<metadata name="Designer">Jeanne Dupont</metadata>'])), dit);
  assert.deepEqual(await messages('a.xlsx', zip(['docProps/core.xml', '<dc:creator>openpyxl</dc:creator>'])), []);
});
test('P3 : une archive illisible ou protégée est signalée, jamais passée sous silence', async () => {
  assert.match((await messages('a.zip', Buffer.from('PK\x03\x04 coupée')))[0]!, /illisible/);
  assert.match((await messages('a.zip', zip(['x.txt', 'x', { chiffre: true }])))[0]!, /mot de passe/);
  assert.equal((await messages('a.7z', Buffer.from('7z\xbc\xaf\x27\x1c', 'latin1'))).length, 1);
});
test('P3 : une archive piégée ne remplit pas la mémoire et ne tourne pas sans fin', async () => {
  const bombe = zip(['zeros.txt', Buffer.alloc(80 << 20), { annonce: 10 }]), avant = performance.now();
  const r = await examiner('bombe.zip', memoire(bombe)); assert.ok(r.partiel); assert.ok(performance.now() - avant < 8000);
  let poupee = zip(['fond.txt', 'rien']); for (let i = 0; i < 12; i++) poupee = zip(['dedans.zip', poupee]);
  assert.ok((await examiner('poupee.zip', memoire(poupee))).partiel);
  const boucle = exif(); boucle.writeUInt32BE(8, 42); boucle.writeUInt32BE(8, 54); await messages('a.png', png(morceauPng('eXIf', boucle)));
});
test('P3 : des octets au hasard ne font jamais planter le contrôle', async () => {
  let g = 7; const alea = () => (g = (g * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  const modeles = [jpeg(bloc(0xe1, Buffer.concat([Buffer.from('Exif\0\0'), exif()]))), png(morceauPng('eXIf', exif())), webp(morceauWebp('EXIF', exif())), zip(['docProps/core.xml', '<dc:creator>x</dc:creator>']), Buffer.from('%PDF-1.7 4 0 obj << /Type /ObjStm /FlateDecode >>\nstream\nxx\nendstream /Author (a')];
  for (let i = 0; i < 1500; i++) { const o = Buffer.from(modeles[i % modeles.length]!); for (let n = 0; n < 6; n++) o[Math.floor(alea() * o.length)] = Math.floor(alea() * 256); const x = o.subarray(0, i % 3 ? o.length : Math.floor(alea() * o.length)); await examiner('x', memoire(x)); nettoyerImage(x); }
});
test('P3 : un dossier entier, en ligne de commande', async () => {
  const d = mkdtempSync(join(tmpdir(), 'babel-scan-'));
  try { mkdirSync(join(d, 'node_modules')); writeFileSync(join(d, 'photo.png'), png(morceauPng('eXIf', exif()))); writeFileSync(join(d, 'vide.txt'), '');
    const { problemes } = await scanner(d); assert.equal(problemes.filter((p) => p.niveau === 'erreur').length, 1); assert.equal(problemes.filter((p) => p.chemin === 'photo.png').length, 3);
  } finally { rmSync(d, { recursive: true }); }
});
