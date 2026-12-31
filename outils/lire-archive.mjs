// Un lecteur d'archive écrit d'après docs/ARCHIVE.md seulement, sans le moteur de Babel : la preuve que le format se relit sans l'app.
//   node outils/lire-archive.mjs <dossier de l'archive> [identifiant d'une fiche | --tout]
// Les huit mots sont demandés, ou lus dans BABEL_PHRASE. Il faut l'outil « age » dans le PATH, ou son chemin dans AGE : il ouvre la clé de secours.
import { execFileSync } from 'node:child_process';
import { createDecipheriv, createHash, createHmac, hkdfSync, scryptSync, timingSafeEqual } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { zstdDecompressSync } from 'node:zlib';

const base = process.argv[2], voulue = process.argv[3], lire = (c) => readFileSync(join(base, c)), hmac = (cle, ...m) => { const h = createHmac('sha256', cle); for (const x of m) h.update(x); return h.digest(); };
if (!base) { console.error('node outils/lire-archive.mjs <dossier> [identifiant | --tout]'); process.exit(2); }

/** age, destinataire « scrypt » : https://age-encryption.org/v1 */
function ouvrirAge(o, phrase) {
  if (o.subarray(0, 11).toString() === '-----BEGIN ') o = Buffer.from(o.toString().replace(/-----[^-]+-----/g, ''), 'base64');
  const fin = o.indexOf('\n--- ') + 1, ligne = o.indexOf('\n', fin), [, recette, corps] = /^age-encryption\.org\/v1\n-> scrypt (.+)\n([^]+)\n$/.exec(o.subarray(0, fin).toString()) ?? [];
  if (!recette) throw new Error('pas un objet de ce format');
  const [sel, effort] = recette.split(' '), poly = (cle, nonce, m) => { const d = createDecipheriv('chacha20-poly1305', cle, nonce, { authTagLength: 16 }); d.setAuthTag(m.subarray(-16)); return Buffer.concat([d.update(m.subarray(0, -16)), d.final()]); };
  const N = 2 ** Number(effort), enveloppe = scryptSync(phrase, Buffer.concat([Buffer.from('age-encryption.org/v1/scrypt'), Buffer.from(sel, 'base64')]), 32, { N, r: 8, p: 1, maxmem: 256 * N * 8 + (1 << 20) });
  const cle = poly(enveloppe, Buffer.alloc(12), Buffer.from(corps, 'base64')), derive = (selDe, info) => Buffer.from(hkdfSync('sha256', cle, selDe, info, 32));
  if (!timingSafeEqual(hmac(derive('', 'header'), o.subarray(0, fin + 3)), Buffer.from(o.subarray(fin + 4, ligne).toString(), 'base64'))) throw new Error('en-tête modifié');
  const contenu = o.subarray(ligne + 1), k = derive(contenu.subarray(0, 16), 'payload'), clair = [], BLOC = (64 << 10) + 16;
  for (let i = 16, n = 0; i < contenu.length; i += BLOC, n++) { const nonce = Buffer.alloc(12); nonce.writeUInt32BE(n, 7); nonce[11] = i + BLOC >= contenu.length ? 1 : 0; clair.push(poly(k, nonce, contenu.subarray(i, i + BLOC))); }
  return Buffer.concat(clair);
}
const dezstd = (v) => zstdDecompressSync(v, { maxOutputLength: 256 << 20 });

const annonce = JSON.parse(lire('catalogue.json')); if (annonce.version !== 2) throw new Error(`version ${annonce.version}`);
const saisie = createInterface({ input: process.stdin, output: process.stderr }), mots = (process.env.BABEL_PHRASE ?? await saisie.question('Les huit mots : ')).trim().toLowerCase().normalize('NFD').replace(/[^a-z]+/g, (x) => (/\s/.test(x) ? ' ' : '')); saisie.close();
const secours = ouvrirAge(lire('cles/phrase.age'), mots).toString().split('\n').find((l) => l.startsWith('AGE-SECRET-KEY-'));
// La clé passe par l'entrée d'age, jamais par le disque.
const trousseau = execFileSync(process.env.AGE ?? 'age', ['--decrypt', '--identity', '-', join(base, 'cles/secours.age')], { input: `${secours}\n` }).toString();
if (!trousseau.includes(`\narchive ${annonce.archive}\n`)) throw new Error("ce n'est pas le trousseau de cette archive");
const cles = [...trousseau.matchAll(/^cle (\S+)$/gm)].map((m) => ({ secret: m[1], noms: hmac(m[1], 'babel/2/noms') }));
const nommer = (cle, ...m) => hmac(cle.noms, ...m).subarray(0, 20).toString('hex'), chemin = (n) => `objets/${n.slice(0, 2)}/${n.slice(2)}.age`;
function ouvrir(o) { for (const c of [...cles].reverse()) { let v; try { v = ouvrirAge(o, c.secret); } catch { continue; } return [dezstd(v), c]; } throw new Error('aucune clé ne convient'); }
function objet(nom) { const [v, c] = ouvrir(lire(chemin(nom))); if (nommer(c, 'contenu\0', v) !== nom) throw new Error(`${nom} : ce n'est pas le bon contenu`); return v; }
const json = (nom) => JSON.parse(objet(nom));

const SIMPLES = Object.fromEntries(Object.entries({ a: 'àâäáã', c: 'ç', e: 'éèêë', i: 'îïí', n: 'ñ', o: 'ôöóõ', u: 'ùûüú', y: 'ÿ', oe: 'œ', ae: 'æ' }).flatMap(([a, l]) => [...l].map((x) => [x, a])));
const adresse = (titre) => [...titre.toLowerCase()].map((c) => SIMPLES[c] ?? (/[a-z0-9]/.test(c) ? c : '-')).join('').replace(/-+/g, '-').replace(/^-/, '').slice(0, 60).replace(/-+$/, '');

const tete = JSON.parse(ouvrir(lire('tete.age'))[0]); if (tete.version !== 2 || tete.archive !== annonce.archive) throw new Error('tête inattendue');
const fiches = new Map(), corbeille = new Map();
for (const nom of Object.values(tete.catalogues)) {
  const t = json(nom);
  t.id.forEach((id, n) => { const infos = Object.fromEntries(Object.entries(t.infos).map(([k, l]) => [k, l[n]]).filter(([, v]) => v !== null)); const vrai = !id || id.startsWith('-') ? adresse(infos.titre) + id : id; fiches.set(vrai, { id: vrai, rayon: t.rayon[n], jeton: t.jeton[n], date: t.date[n], infos }); });
}
if (tete.divers) for (const r of json(tete.divers).corbeille) corbeille.set(r.carte.jeton, r.carte);
for (const x of [...tete.segments.flatMap(json), ...tete.journal]) {
  if (x.o === 'fiche') fiches.set(x.c.id, x.c);
  else if (x.o === 'retirer') { const c = fiches.get(x.id); if (c) { fiches.delete(x.id); corbeille.set(c.jeton, c); } }
  else if (x.o === 'oublier') corbeille.delete(x.j);
}

function fiche({ id, jeton }) {
  const periode = Number(jeton.split('~')[1] ?? 0), f = JSON.parse(ouvrir(lire(chemin(nommer(cles[periode], 'fiche\0', id, '\0', jeton))))[0]);
  if (f.id !== id || f.jeton !== jeton) throw new Error(`${id} : ce n'est pas la bonne fiche`); return f;
}
/** docs/ARCHIVE.md, « Les modèles 3D ». */
function stl(m) {
  const [t, ns, nn] = [88, 92, 96].map((i) => m.readUInt32LE(i)); let p = 101;
  const suite = (n) => { const v = m.subarray(p, p += n * 4); return (i) => Buffer.from([v[i], v[n + i], v[2 * n + i], v[3 * n + i]]); };
  const [sx, sy, sz, nx, ny, nz, a, b, c, f] = [ns, ns, ns, nn, nn, nn, t, t, t, t].map(suite), l = [m.subarray(8, 88), m.subarray(88, 92)]; let ps = 0, pn = 0;
  for (let i = 0; i < t; i++) {
    const s = [a, b, c].map((x) => { const e = x(i).readUInt32LE(); return e ? ps - e : ps++; }), e = f(i).readUInt32LE(), n = e ? pn - e : pn++;
    l.push(nx(n), ny(n), nz(n), ...s.flatMap((k) => [sx(k), sy(k), sz(k)]), m[100] ? m.subarray(p + i * 2, p + i * 2 + 2) : Buffer.alloc(2));
  }
  return Buffer.concat(l);
}
function piece(p) {
  if (p.gros) { if (!existsSync(join(base, chemin(p.objet)))) return null; return ouvrirAge(lire(chemin(p.objet)), p.gros.cle).subarray(0, p.taille); }
  const v = objet(p.objet), o = p.maille ? stl(v) : v; if (o.length !== p.taille) throw new Error(`${p.nom} : ${o.length} octets au lieu de ${p.taille}`); return o;
}

if (voulue === '--tout') {
  // Tout ouvrir, et donner l'empreinte de chaque texte et de chaque fichier. `null` : un gros fichier resté dans une Release.
  const h = (o) => (o ? createHash('sha256').update(o).digest('hex') : null);
  console.log(JSON.stringify([...fiches.values()].map((c) => { const f = fiche(c); return { id: c.id, rayon: c.rayon, titre: c.infos.titre, texte: h(f.texte), pieces: Object.fromEntries(f.pieces.map((p) => [p.nom, h(piece(p))])) }; })));
} else if (voulue) { const c = fiches.get(voulue); if (!c) throw new Error('fiche inconnue'); console.log(fiche(c).texte); }
else for (const c of [...fiches.values()].sort((a, b) => `${a.rayon}/${a.id}`.localeCompare(`${b.rayon}/${b.id}`))) console.log(`${c.rayon}/${c.id} : ${c.infos.titre}`);
