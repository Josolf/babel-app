// Petit atelier de pixel art : une grille, une palette fixe, aucune retouche automatique.
import { writeFileSync } from 'node:fs';
import { deflateSync, crc32 } from 'node:zlib';

/** Chaque couleur a une lettre, pour pouvoir dessiner les petits objets en texte. */
export const PALETTE = {
  0: '#0c0a1d',
  a: '#15122f', b: '#1f1a49', c: '#2d2768', d: '#423b8c', e: '#6260b4', f: '#8f95dc', g: '#c0caf5', h: '#f1f3ff', // nuit
  i: '#291a3d', j: '#432851', k: '#653c60', l: '#8b5468', m: '#b2756c', n: '#d59d78', o: '#f0ca90', p: '#fdecbd', // pierre
  q: '#33192b', r: '#562a32', s: '#824234', t: '#b0663c', u: '#d99650', // bois
  v: '#ff9b3d', w: '#ffcf5c', x: '#fff3b0', // feu
  A: '#661b3c', B: '#b12c47', C: '#e95753', D: '#ff9c80', // rouge
  E: '#143a4b', F: '#1c6a6b', G: '#37a282', H: '#8adb9a', // vert
  I: '#213d8d', J: '#3175cf', K: '#70c5f2', // bleu
  L: '#a94790', M: '#ef8dc0', N: '#3b4163', O: '#697395', P: '#a7b2ca', // rose, métal
  // pierres de la tour : ivoire, ardoise, basalte ; turquoise ; marbre rose, roche brûlée ; fleurs
  'α': '#2a2148', 'β': '#453a68', 'γ': '#6d6088', 'δ': '#9a8fa8', 'ε': '#c7bfc4', 'ζ': '#e6dfd2', 'η': '#f7f1dd', 'θ': '#fffdf2',
  'а': '#14182f', 'б': '#232c4a', 'в': '#37466a', 'г': '#52668a', 'д': '#748aa9', 'е': '#9db1c8', 'ж': '#cbd9e5', 'з': '#f0f7fb',
  'ι': '#0c0a1d', 'κ': '#181530', 'λ': '#262145', 'μ': '#37315c', 'ν': '#4d4675', 'ξ': '#6d6595', 'ο': '#9d96c0', 'π': '#d8d4ee',
  'ρ': '#0f6e84', 'σ': '#27b8bd', 'τ': '#9ff5e4',
  'Ⲁ': '#2b1a3f', 'Ⲃ': '#4d2f5c', 'Ⲅ': '#77497a', 'Ⲇ': '#a56c94', 'Ⲉ': '#cf98ae', 'Ⲋ': '#ecc3c8', 'Ⲍ': '#fbe3dc', 'Ⲏ': '#fff8f0',
  'Ⰰ': '#0e0a14', 'Ⰱ': '#1b1420', 'Ⰲ': '#2c2029', 'Ⰳ': '#403036', 'Ⰴ': '#594548', 'Ⰵ': '#7a615f', 'Ⰶ': '#ab8d82', 'Ⰷ': '#e6cdb4',
  'Ձ': '#ffd3e2', 'Ղ': '#ff9fc0', 'Ճ': '#d9648f',
};
let numero = 0x4e00; const rampe = (...l) => l.map((h) => { const k = String.fromCodePoint(numero++); PALETTE[k] = h; return k; });
/** Gammes de matières et de ciels, du sombre au clair. */
export const G = {
  or: rampe('#1f1712', '#40301a', '#6b5220', '#987828', '#c39f35', '#e2c553', '#f6e58a', '#fffbd6'),
  cuivre: rampe('#211319', '#46222a', '#733a32', '#a35a3c', '#cd8450', '#eab177', '#fbdfae'),
  argent: rampe('#171a30', '#2f3452', '#525a7c', '#7f89a8', '#adb8cf', '#d8e1ec', '#ffffff'),
  fer: rampe('#080b1c', '#10162f', '#1a2347', '#283562', '#3c4e85'),
  verre: rampe('#1b2a5c', '#29417f', '#4164a6', '#6a92c9', '#a3c6e6', '#dff1fb'),
  roche: rampe('#14131d', '#25242f', '#3a3945', '#53525e', '#706f79', '#929198', '#b9b7b8', '#dfdcd6'),
  patine: rampe('#0d2836', '#13424c', '#1c6464', '#318c80', '#5bb59c', '#95d8b8', '#d8f5de'),
  violet: rampe('#1a1036', '#2f1c5c', '#4c2f88', '#7048b4', '#9a72d6', '#c6a5ee', '#efdfff'),
  rose: rampe('#3a1438', '#682452', '#a03d70', '#d3628c', '#f08cac', '#fbbccb', '#ffe8ea'),
  automne: rampe('#2f1424', '#5b2028', '#92382a', '#c85c2c', '#e98a38', '#f6ba50', '#fde596'),
  neige: rampe('#2a3562', '#465a8c', '#6d86b4', '#9ab2d2', '#c4d6e8', '#e4eef6', '#ffffff'),
  ombre: rampe('#0a0912', '#16141f', '#25222f', '#3a3644', '#575262', '#7e7888', '#b4aeba'),
  bois: rampe('#24141c', '#432327', '#6a3a2d', '#935a38', '#bd8248', '#dfae68', '#f6d9a0'),
  feuille: rampe('#0f2b34', '#17453f', '#226349', '#3a8752', '#63ac5b', '#9ccf6f', '#d8ec9e'),
  herbe: rampe('#12303a', '#1a4a44', '#28684b', '#418a52', '#6cae5c', '#a6d072', '#dcee9e'),
  rouge: rampe('#2a0f22', '#551a2e', '#8a2836', '#bc4340', '#df6a50', '#f49c74', '#ffd2a8'),
  bleu: rampe('#10163a', '#1a2a60', '#264690', '#3a6dbd', '#62a0dc', '#a0d0f2', '#e0f4ff'),
  creme: rampe('#4a3440', '#7a5c58', '#a98a74', '#cfb592', '#e8d6b0', '#f7ecd0', '#fffaf0'),
  sable: rampe('#4a2c3a', '#7a4a46', '#ab7350', '#d19c62', '#e9c27e', '#f7dfa4', '#fff3cf'),
  beton: rampe('#0b0c1c', '#14162c', '#1f2340', '#2d3358', '#414a77', '#5d6a9c'),
  neonA: rampe('#3a0b3c', '#7d1565', '#cf2c8a', '#ff5fae', '#ffb3da'),
  neonB: rampe('#062b45', '#0b5d7d', '#13a3b8', '#45e4e4', '#c4fff6'),
  cielAube: rampe('#46508c', '#6e6bab', '#a182b8', '#d49bb6', '#f0b9ac', '#fad7ae', '#fff0d2', '#fffaf0'),
  cielJour: rampe('#4a648f', '#6484ae', '#84a7cb', '#a9c8e0', '#cde1ee', '#e9f3f8', '#f7fbfd', '#fefeff'),
  cielSoir: rampe('#141238', '#25205a', '#43327c', '#724690', '#ab5f93', '#dd8486', '#f9b47c', '#ffe0a0'),
  cielOrage: rampe('#0c1b2b', '#12293c', '#1a3b4e', '#275262', '#3d7078', '#639390', '#9bbfae', '#cfe3d0'),
  merAube: rampe('#2a3468', '#3a4a86', '#5468a4', '#7f8dc0', '#b0b0d4', '#ecc6c6', '#fff0dc'),
  merJour: rampe('#13296a', '#1b3a80', '#275198', '#3a6db4', '#5f96d0', '#98c8ea', '#f0faff'),
  merSoir: rampe('#120f36', '#1f1a50', '#352763', '#57387c', '#8b5190', '#d57f88', '#ffcf9a'),
  merNuit: rampe('#0b1236', '#121d4d', '#1b2d69', '#28458c', '#3f68b3', '#74a0d8', '#c4e2f6'),
};
const CLES = Object.keys(PALETTE), RANG = Object.fromEntries(CLES.map((c, i) => [c, i + 1]));
const gamme = (...l) => Object.fromEntries(l.flatMap((g) => [...g].slice(1).map((c, i) => [g[i], c])));
const CLAIR = gamme('abcdefgh', 'ijklmnop', 'qrstuo', 'ABCD', 'EFGH', 'IJK', 'LM', 'NOPg', 'vwx'), SOMBRE = { ...gamme('hgfedcba0', 'ponmlkjia', 'utsrqa', 'xwvts', 'DCBAia', 'HGFEa', 'KJIb', 'MLAi', 'PONb') };
const bloc = (t, d) => { const b = Buffer.concat([Buffer.from(t), d]), n = Buffer.alloc(4), c = Buffer.alloc(4); n.writeUInt32BE(d.length); c.writeUInt32BE(crc32(b)); return Buffer.concat([n, b, c]); };

export class Toile {
  constructor(l, h, dx = 0) { this.dx = dx; this.l = l; this.h = h; this.o = new Uint16Array(l * h); this.brille = new Uint8Array(l * h); this.feu = 0; this.plan = 0; this.plans = new Uint8Array(l * h); }
  px(x, y, c) { x = Math.round(x) + this.dx; y = Math.round(y); if (x >= 0 && y >= 0 && x < this.l && y < this.h) { this.o[y * this.l + x] = RANG[c]; this.brille[y * this.l + x] = this.feu; this.plans[y * this.l + x] = this.plan; } return this; }
  lit(x, y) { x += this.dx; return x >= 0 && y >= 0 && x < this.l && y < this.h ? CLES[this.o[y * this.l + x] - 1] : undefined; }
  r(x, y, w, h, c) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.px(x + i, y + j, c); return this; }
  /** Boîte cernée : contour, fond, arête éclairée en haut, arête sombre en bas. */
  b(x, y, w, h, c, haut, bas, bord = '0') { this.r(x, y, w, h, bord).r(x + 1, y + 1, w - 2, h - 2, c); if (haut) this.r(x + 1, y + 1, w - 2, 1, haut); if (bas) this.r(x + 1, y + h - 2, w - 2, 1, bas); return this; }
  ligne(x0, y0, x1, y1, c) { const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1); for (let i = 0; i <= n; i++) this.px(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n, c); return this; }
  disque(cx, cy, r, c, ry = r) { for (let j = -ry; j <= ry; j++) { const w = Math.round(r * Math.sqrt(Math.max(0, 1 - (j / (ry + 0.35)) ** 2))); this.r(cx - w, cy + j, w * 2 + 1, 1, c); } return this; }
  /** Petit objet dessiné lettre par lettre ; le point est transparent. */
  s(x, y, dessin, miroir) { dessin.trim().split('\n').forEach((q, j) => { const t = [...q.trim()]; if (miroir) t.reverse(); t.forEach((k, i) => k !== '.' && this.px(x + i, y + j, k)); }); return this; }
  /** Dégradé vertical par paliers, avec une trame régulière de trois lignes entre deux tons. */
  degrade(x, y, w, paliers) {
    for (const [c, h] of paliers) { this.r(x, y, w, h, c); y += h; }
    y -= paliers.reduce((s, p) => s + p[1], 0);
    paliers.slice(0, -1).forEach(([c, h], k) => { y += h; const c2 = paliers[k + 1][0]; for (let i = 0; i < w; i++) { if (i % 4 === 0) this.px(x + i, y - 3, c2); if (i % 2 === 0) this.px(x + i, y - 1, c2); if (i % 4 === 2) this.px(x + i, y + 1, c); } }); return this;
  }
  /** Nuage : des boules éclairées de haut-gauche, en aplats francs. */
  nuage(boules, tons, lx = -0.55, ly = -0.83) {
    const [x0, x1, y0, y1] = [Math.min(...boules.map((b) => b[0] - b[2])), Math.max(...boules.map((b) => b[0] + b[2])), Math.min(...boules.map((b) => b[1] - b[2])), Math.max(...boules.map((b) => b[1] + b[2]))];
    const g = new Map();
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      let m = 0, v = -9; for (const [cx, cy, r] of boules) { const z = r * r + r * 0.6 - (x - cx) ** 2 - (y - cy) ** 2; if (z > m) { m = z; const a = (x - cx) / r, b = (y - cy) / r; v = a * lx * 0.8 + b * ly * 0.8 + Math.sqrt(Math.max(0, 1 - a * a - b * b)) * 0.55; } }
      if (v > -9) g.set(x + ',' + y, Math.max(0, Math.min(tons.length - 1, Math.floor((0.9 - v) / 1.25 * tons.length))));
    }
    const n = new Map(g); for (const [k, v] of g) { const [x, y] = k.split(',').map(Number), t = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([i, j]) => g.get((x + i) + ',' + (y + j))).filter((q) => q !== undefined); if (t.length > 2 && !t.includes(v)) n.set(k, t[0]); }
    for (const [k, v] of n) { const [x, y] = k.split(',').map(Number); this.px(x, y, tons[v]); } return this;
  }
  poly(pts, c) {
    const ys = pts.map((p) => p[1]);
    for (let y = Math.round(Math.min(...ys)); y <= Math.round(Math.max(...ys)); y++) {
      const xs = []; pts.forEach(([x0, y0], k) => { const [x1, y1] = pts[(k + 1) % pts.length]; if ((y0 <= y + 0.01) !== (y1 <= y + 0.01)) xs.push(x0 + (y + 0.01 - y0) * (x1 - x0) / (y1 - y0)); }); xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) this.r(Math.round(xs[k]), y, Math.max(1, Math.round(xs[k + 1]) - Math.round(xs[k])), 1, c);
    } return this;
  }
  anneau(cx, cy, r, e, c, a0 = -9, a1 = 9) { for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) { const d = Math.hypot(x, y), a = Math.atan2(y, x); if (d <= r + 0.35 && d > r - e + 0.35 && a >= a0 && a <= a1) this.px(cx + x, cy + y, c); } return this; }
  engrenage(cx, cy, r, dents, c, clair, sombre, trou = '0', tourne = 0) {
    for (let y = -r - 2; y <= r + 2; y++) for (let x = -r - 2; x <= r + 2; x++) { const d = Math.hypot(x, y), a = ((Math.atan2(y, x) + tourne + 9) / (2 * Math.PI)) * dents % 1; const max = a < 0.5 ? r + 2 : r; if (d > max + 0.3) continue; const l = (-x - y) / (r * 1.4); this.px(cx + x, cy + y, d > r - 2 ? (l > 0.35 ? clair : l < -0.45 ? sombre : c) : d < r * 0.24 ? trou : (d > r * 0.42 && d < r * 0.74 && Math.abs(((Math.atan2(y, x) + tourne + 9) / (Math.PI / 2)) % 1 - 0.5) < 0.32 && r > 6) ? trou : c); } return this;
  }
  /** Tout ce qui est dessiné ici émet sa lumière : l'éclairage n'y touche pas. */
  allume(f) { this.feu = 1; f(this); this.feu = 0; return this; }
  /**
   * Éclairage par paliers francs : chaque couleur glisse d'un cran dans sa propre gamme.
   * lumieres : [x, y, rayon, écrasement vertical] ; ambiance : nombre de crans d'ombre loin de tout.
   */
  eclairer(ambiance, lumieres) {
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.l; x++) {
      const k = y * this.l + x; if (this.brille[k] || !this.o[k]) continue;
      let m = 9; for (const [cx, cy, r, e = 1] of lumieres) m = Math.min(m, Math.hypot(x - cx, (y - cy) / e) / r); m += (x + y) % 2 ? 0.035 : -0.035;
      const n = m < 0.42 ? -1 : m < 1 ? 0 : m < 1.55 ? 1 : m < 2.2 ? 2 : 3; let c = CLES[this.o[k] - 1];
      if (n < 0) c = CLAIR[c] ?? c; else for (let i = 0; i < Math.min(n, ambiance); i++) c = SOMBRE[c] ?? c; this.o[k] = RANG[c];
    } return this;
  }
  coller(t, x, y) { for (let j = 0; j < t.h; j++) for (let i = 0; i < t.l; i++) { const v = t.o[j * t.l + i]; if (v && x + i >= 0 && x + i < this.l && y + j >= 0 && y + j < this.h) this.o[(y + j) * this.l + x + i] = v; } return this; }
  /** teinte : lumière [r, v, b] posée sur le plan 1 (la tour) ; le ciel, les salles (plan 2) et les enseignes (plan 3) gardent leurs couleurs.
   *  Rend, pour chaque chroma, les couleurs de la palette qui changent : { nom: { rang: '#rrvvbb' } }. */
  png(f, z = 1, teinte, chromas = {}) {
    const l = this.l * z, h = this.h * z, br = Buffer.alloc((l + 1) * h), pl = [0, 0, 0], rang = new Map([[0, 0]]);
    const eclaire = (cle, t) => [1, 3, 5].map((i, m) => Math.min(255, Math.round(parseInt(PALETTE[cle].slice(i, i + 2), 16) * (t ? teinte[m] : 1)))), usages = [];
    const indice = (k) => {
      const c = this.o[k]; if (!c) return 0; const p = this.plans[k], cle = CLES[c - 1], t = p === 1 && !!teinte && !'vwx'.includes(cle), q = c * 4 + (p === 1 || p === 3 ? p : 0); let n = rang.get(q); if (n !== undefined) return n;
      n = pl.length / 3; if (n > 255) throw new Error('Trop de couleurs pour une seule image.'); rang.set(q, n); if (p === 1 || p === 3) usages.push([n, cle, t]); pl.push(...eclaire(cle, t)); return n;
    };
    for (let y = 0; y < h; y++) for (let x = 0; x < l; x++) br[y * (l + 1) + 1 + x] = indice(((y / z) | 0) * this.l + ((x / z) | 0));
    const t = Buffer.alloc(13); t.writeUInt32BE(l, 0); t.writeUInt32BE(h, 4); t[8] = 8; t[9] = 3;
    writeFileSync(f, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), bloc('IHDR', t), bloc('PLTE', Buffer.from(pl)), bloc('tRNS', Buffer.from([0])), bloc('IDAT', deflateSync(br, { level: 9 })), bloc('IEND', Buffer.alloc(0))]));
    return Object.fromEntries(Object.entries(chromas).map(([nom, echanges]) => { const vers = new Map(echanges.flatMap(([de, a]) => de.map((c, i) => [c, a[Math.round(i * (a.length - 1) / (de.length - 1))]]))); return [nom, Object.fromEntries(usages.filter(([, c]) => vers.has(c)).map(([n, c, t]) => [n, '#' + eclaire(vers.get(c), t).map((v) => v.toString(16).padStart(2, '0')).join('')]))]; }));
  }
}
