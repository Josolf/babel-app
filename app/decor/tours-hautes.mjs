// Treize tours hautes et élancées. Chacune abrite les six mêmes salles, empilées.
import { CX, DX, G, H, L, MER, Toile, borne, decor, dessus, eclaircir, eclat, ecume, h2, lampion, lum, metal, mix, mod, mousse, salle, socle, tambour, ton, touffes, tuyau } from './scene.mjs';
import { PIECES } from './pieces.mjs';
const O = G.or, S = G.argent, F = G.fer, V = G.verre, R = G.roche, B = G.bois, E = G.feuille, U = G.rouge, I = G.bleu, C = G.creme, K = G.cuivre;
const NOMS = ['logiciels', 'mes-outils', 'modeles-3d', 'configurations', 'scripts', 'procedures'];
const toile = () => new Toile(L, H, DX), cadreDe = (P, fond = P) => [['0', '0'], [P[P.length - 1], P[P.length - 3]], [fond[2], fond[1]]];
/** Pose les six salles, de haut en bas : [x au centre, y, largeur, hauteur]. */
const six = (t, places, forme, cadre) => places.forEach(([x, y, w, h], i) => salle(t, CX + Math.round(x) - (w >> 1), y, w, h, PIECES[NOMS[i]], forme, typeof cadre === 'function' ? cadre(i) : cadre));
/** Remplit une forme : pour chaque point de la boîte, teinte(x, y) ou rien. */
const forme = (t, x0, x1, y0, y1, f) => { for (let y = y0; y < y1; y++) for (let x = x0; x <= x1; x++) { const c = f(x, y); if (c) t.px(CX + x, y, c); } };
/** Un fût rond : rayon(y), puis motif(u, s, j, y), s étant la distance le long du mur. */
const fut = (t, cx, y0, y1, rayon, motif) => { for (let y = y0; y < y1; y++) { const r = rayon(y); for (let x = -Math.floor(r); x <= r; x++) { const u = x / (r + 0.5), c = motif(u, Math.asin(u) * r, y - y0, y); if (c) t.px(CX + cx + x, y, c); } } };
/** Un toit pointu ; y est le bas, h la hauteur. */
const cone = (t, cx, y, r, h, P, creux = 1.25, pas = 5) => { for (let j = 0; j < h; j++) { const w = Math.round(r * (1 - j / h) ** creux); for (let x = -w; x <= w; x++) t.px(CX + cx + x, y - 1 - j, ton(P, borne(lum(x / (w + 0.5)) * 0.95 - (j % pas === 0 ? 0.2 : 0) - (mod(x + (Math.floor(j / pas) % 2) * 3, 6) === 0 ? 0.08 : 0), 0.08, 0.95))); } };
/** Un balcon rond avec son garde-corps. */
const balcon = (t, cx, y, r, P, b = 3, garde = true) => {
  tambour(t, CX + cx, y, y + 5, r, b, (u, s, j) => ton(P, borne(metal(u) + [0.32, 0.1, -0.12, -0.35, -0.6][j], 0, 1))); if (!garde) return;
  for (let x = -r; x <= r; x++) { const y1 = y + Math.round(b * Math.sqrt(1 - (x / (r + 0.5)) ** 2)); t.px(CX + cx + x, y1 - 6, ton(P, borne(metal(x / r) + 0.15, 0, 1))); if (mod(x + 300, 5) === 0 || Math.abs(x) === r) t.r(CX + cx + x, y1 - 5, 1, 5, P[x < 0 ? P.length - 3 : P.length - 5]); }
};
const palmier = (t, x, y, h) => { for (let j = 0; j < h; j++) t.r(CX + x + Math.round(4 * Math.sin(j / h * 1.5)), y - j, 3, 1, j % 4 ? B[3] : B[5]); const X = CX + x + 5, Y = y - h; for (const [a, b] of [[-15, 3], [-13, -5], [-4, -9], [7, -8], [14, -3], [14, 5]]) for (let i = 0; i < 12; i++) { const k = i / 12, px = X + a * k, py = Y + b * k + 5 * k * k; t.r(Math.round(px), Math.round(py), 2, 2 + (i % 2), E[k < 0.4 ? 3 : 4]).px(px, py, E[5]); } };

/** Le Grand Orgue : un gratte-ciel de tuyaux, en gradins. */
export function orgue(moment) {
  const t = toile(), m = decor(t, moment, { reflets: [[CX, 70, O[4], O[6]]] });
  for (const [a, l] of [[-150, 14], [-92, 22], [-40, 14], [20, 30], [84, 16], [130, 14]]) eclaircir(t, m.C, (x, y) => { const k = (190 - y) / 190, c = CX + a * k * 1.4 + a * 0.15; return k > 0 && x >= c && x < c + l * (0.3 + k); });
  t.plan = 1; const rangee = (x0, n, l, f, bas) => { for (let i = 0; i < n; i++) tuyau(t, CX + x0 + i * l, f(i), bas, l); };
  // gradins du bas, puis du milieu
  rangee(-92, 5, 7, (i) => 156 - i * 12, 200); rangee(57, 5, 7, (i) => 108 + i * 12, 200);
  t.r(CX - 58, 118, 117, 84, 'r'); for (let x = -58; x <= 58; x++) { const v = lum(x / 58); t.r(CX + x, 118, 1, 84, v > 0.8 ? 's' : v < 0.34 ? 'q' : 'r'); }
  rangee(-58, 5, 6, (i) => 70 - i * 9, 120); rangee(29, 5, 6, (i) => 34 + i * 9, 120);
  t.r(CX - 28, 40, 57, 80, 'r').r(CX - 28, 40, 12, 80, 's').r(CX + 20, 40, 9, 80, 'q');
  // la tourelle du sommet
  for (let i = 0; i < 9; i++) { const a = -Math.PI / 2 + Math.PI * (i + 0.5) / 9, x = Math.sin(a) * 28, l = Math.max(3, Math.round(Math.cos(a) * 9.6)); tuyau(t, CX + Math.round(x - l / 2), 6 + Math.round((1 - Math.cos(a)) * 14), 46, l); }
  const corniche = (y, r) => { for (let x = -r; x <= r; x++) { const v = metal(x / r); [0.3, 0.12, -0.15, -0.3, -0.55].forEach((q, j) => t.px(CX + x, y + j, ton(O, borne(v + q, 0, 1)))); if (mod(x, 6) < 3) t.px(CX + x, y + 5, O[2]); } };
  corniche(43, 32); corniche(80, 31); corniche(116, 62); corniche(157, 61);
  for (const [x, y, h] of [[-29, 48, 32], [25, 48, 32], [-29, 85, 31], [25, 85, 31], [-59, 121, 36], [-2, 121, 36], [55, 121, 36], [-59, 162, 38], [-2, 162, 38], [55, 162, 38]]) for (let i = 0; i < 5; i++) t.r(CX + x + i, y, 1, h, O[[5, 6, 4, 3, 1][i]]);
  six(t, [[0, 51, 44, 27], [0, 88, 44, 26], [-29, 125, 44, 29], [30, 125, 44, 29], [-29, 166, 44, 30], [30, 166, 44, 30]], 'ogive', cadreDe(O));
  const clavier = (y, r, h, pas) => { for (let x = -r; x <= r; x++) { const q = mod(x + 700, pas), n = mod(Math.floor((x + 700) / pas), 7), v = lum(x / r); t.r(CX + x, y, 1, 3, ton(O, borne(v + 0.2, 0, 1))).px(CX + x, y + 2, O[1]); for (let j = 3; j < h; j++) t.px(CX + x, y + j, q === 0 ? S[1] : j === 3 ? S[3] : j > h - 3 ? S[v > 0.55 ? 3 : 2] : v > 0.62 ? S[6] : v > 0.36 ? S[5] : S[4]); if (n !== 2 && n !== 6 && (q >= pas - 2 || q < 2)) t.r(CX + x, y + 3, 1, Math.round(h * 0.5), '0'); } };
  clavier(201, 96, 13, 8); clavier(213, 112, 16, 10); t.plan = 0; ecume(t, CX - 136, CX + 137, 226, m.M);
  for (const [x, y, r] of [[-104, 40, 2], [-66, 18, 3], [60, 12, 3], [104, 60, 2], [-120, 104, 2]]) eclat(t, CX + x, y, r, O[7], O[5]); return t;
}

/** Le Phare : une flèche de fer ajourée, et la lumière tout en haut. */
export function phare(moment) {
  const t = toile(), m = decor(t, moment, { astres: { soir: [CX - 118, 178, 20], aube: [CX - 124, 180, 18] }, reflets: [[CX, 70, O[3], O[5]]] }), { C } = m, ly = 25;
  if (moment !== 'jour') for (const [k, pente, e] of [[-1, 0.10, 0.105], [1, -0.16, 0.13]]) for (const f of [1, 0.5]) eclaircir(t, C, (x, y) => { const d = (x - CX) * k; return d > 8 && Math.abs(y - ly - d * pente) < 4 * f + d * e * f; }, -DX, L - DX, 0, MER, 1);
  t.plan = 1; const Rr = (y) => 23 + 50 * borne((y - 36) / 168, 0, 1) ** 1.25;
  const barre = (x0, y0, x1, y1, c, d) => { t.ligne(CX + x0, y0, CX + x1, y1, c); t.ligne(CX + x0 + 1, y0, CX + x1 + 1, y1, d); };
  for (const [y0, y1, n] of [[38, 80, 4], [82, 120, 4], [122, 162, 6], [164, 206, 6]]) for (const dos of [1, 0]) for (let e = 0; e < 2; e++) { const a = Math.round(mix(y0, y1, e / 2)), b = Math.round(mix(y0, y1, (e + 1) / 2)), ra = Rr(a) - 2, rb = Rr(b) - 2, f = (i, r) => Math.sin(borne((i + (dos ? 0.5 : 0)) / n * 2 - 1, -1, 1) * 1.35) / Math.sin(1.35) * r;
    for (let i = 0; i < n; i++) { const [p, q] = dos ? [C[m.loin[2]], C[m.loin[2]]] : [F[i < n / 2 ? 4 : 2], F[0]]; barre(f(i, ra), a, f(i + 1, rb), b, p, q); barre(f(i + 1, ra), a, f(i, rb), b, p, q); } if (!dos) for (let x = -Math.round(rb); x <= rb; x++) t.px(CX + x, b, F[x < 0 ? 4 : 2]).px(CX + x, b + 1, F[0]); }
  for (let y = 36; y < 208; y++) { const r = Rr(y); for (const k of [-1, 1]) for (let i = 0; i < 5; i++) t.px(CX + k * (Math.round(r) - i), y, k < 0 ? [O[7], O[5], O[4], O[2], F[0]][i] : [O[1], O[2], O[4], O[3], F[0]][i]); }
  const cadre = [['0', '0'], [O[7], O[5]], [F[2], F[1]]];
  six(t, [[0, 47, 42, 28], [0, 87, 44, 28], [-26, 127, 44, 29], [26, 127, 44, 29], [-32, 168, 48, 30], [32, 168, 48, 30]], 'ogive', cadre);
  balcon(t, 0, 80, 40, O); balcon(t, 0, 119, 54, O); balcon(t, 0, 160, 64, O, 4); balcon(t, 0, 201, 80, O, 5);
  const roc = (cx, y0, l, h, g) => { for (let x = -l; x <= l; x++) { const e = Math.sqrt(1 - (x / (l + 1)) ** 2), f = (x + 300) / 9, k = Math.floor(f), a = h2(k, g), b = h2(k + 1, g), s = Math.round(h * e * (0.6 + 0.6 * mix(a, b, f - k))); for (let j = 0; j < s + 10; j++) t.px(CX + cx + x, y0 - s + j, ton(R, (b > a ? 0.62 : 0.34) + 0.12 * lum(x / l) + (j < 1 ? 0.25 : 0) - j * 0.016 - (h2(k, j >> 3) > 0.7 ? 0.14 : 0))); } };
  for (let x = -84; x <= 84; x++) t.r(CX + x, 209, 1, 14, ton(R, lum(x / 84) * 0.8 - (mod(x, 9) === 0 ? 0.15 : 0))); roc(-90, 224, 30, 22, 1); roc(92, 224, 30, 24, 4); roc(0, 229, 100, 9, 8);
  // la lanterne
  balcon(t, 0, 39, 28, O); for (let x = -14; x <= 14; x++) t.r(CX + x, 10, 1, 31, ton(V, borne(0.35 + 0.5 * lum(x / 14), 0, 1)));
  t.disque(CX, ly, 13, 'w').disque(CX, ly, 11, 'x').disque(CX, ly, 7, O[7]).disque(CX, ly, 3, 'h').anneau(CX, ly, 9, 1, 'w').anneau(CX, ly, 13, 1, 'v'); for (const x of [-15, -8, 7, 14]) t.r(CX + x, 10, 2, 32, F[1]).r(CX + x, 10, 1, 32, x < 0 ? O[5] : O[3]);
  cone(t, 0, 11, 19, 11, O, 0.8, 4); t.plan = 0; ecume(t, CX - 124, CX + 126, 226, m.M); for (const [x, y] of [[-110, 60], [-132, 66], [100, 90], [116, 84]]) t.s(CX + x, y, '0...0\n.0.0.\n..0..'); return t;
}

/** Le Carillon : quatre tambours de boîte à musique, et une cloche au sommet. */
export function carillon(moment) {
  const t = toile(), m = decor(t, moment, { orage: true, reflets: [[CX, 70, O[4], O[6]]] }), { C: c } = m; t.plan = 1;
  t.engrenage(CX - 48, 82, 26, 18, O[2], O[4], O[1], c[2], 0.1); t.engrenage(CX + 46, 62, 22, 16, K[2], K[4], K[1], c[2], 0.3); t.engrenage(CX + 66, 128, 27, 18, O[2], O[4], O[1], c[3], 0); t.engrenage(CX - 66, 140, 20, 14, K[2], K[4], K[1], c[3], 0.2);
  const tamb = (cx, y0, y1, r, g, P) => tambour(t, CX + cx, y0, y1, r, 4, (u, s, j) => { const v = metal(u), q = mod(s + 400, 22); if (j < 2 || q < 1) return ton(P, borne(v - 0.32, 0, 1)); if (q < 2) return ton(P, borne(v + 0.15, 0, 1)); const a = mod(s + 400, 5.5), b = mod(j, 6), n = h2(Math.floor((s + 400) / 5.5) + g, Math.floor(j / 6)); if (n > 0.66 && b > 1 && b < 5 && a > 1 && a < 4) return ton(P, borne(v + (a < 2.2 || b < 2.5 ? 0.35 : -0.45), 0, 1)); return ton(P, borne(v - 0.14, 0.08, 0.9)); });
  const dents = (cx, y, r, P) => tambour(t, CX + cx, y, y + 8, r, 4, (u, s, j) => { const q = mod(s + 600, 6), v = metal(u); return j < 2 ? ton(P, borne(v + 0.3 - j * 0.15, 0, 1)) : j > 6 ? P[0] : q < 3 ? ton(P, borne(v + (q < 1 ? 0.25 : 0.02), 0, 1)) : ton(P, borne(v - 0.55, 0, 0.3)); });
  socle(t, CX, 200, 222, 74, 82, { bombe: 6, arche: 28 });
  tamb(0, 160, 198, 62, 3, O); dents(0, 195, 68, K); tamb(-3, 121, 157, 57, 11, K); dents(-3, 154, 65, O); tamb(2, 83, 118, 38, 29, O); dents(2, 115, 60, K); tamb(-1, 45, 81, 33, 17, K); dents(-1, 78, 41, O);
  const cadre = [['0', '0'], [S[6], S[4]], [K[1], K[0]]];
  six(t, [[-1, 48, 42, 27], [2, 86, 44, 27], [-29, 125, 44, 27], [23, 125, 44, 27], [-27, 164, 46, 28], [27, 164, 46, 28]], 'hublot', cadre);
  // le beffroi
  tambour(t, CX, 40, 46, 38, 3, (u, s, j) => ton(K, borne(metal(u) + [0.3, 0.1, -0.1, 0, -0.3, -0.5][j], 0, 1)));
  for (let j = 0; j < 19; j++) { const k = j / 19, w = Math.round(j < 3 ? 4 + j * 2 : 8 + 7 * k ** 2.6 + (j > 16 ? 2 : 0)); for (let x = -w; x <= w; x++) t.px(CX + x, 19 + j, ton(O, borne(metal(x / (w + 0.5)) - (j === 5 || j === 15 ? 0.3 : 0), 0.05, 1))); } t.disque(CX, 39, 2, O[3]);
  for (const x of [-27, -17, 14, 24]) for (let i = 0; i < 4; i++) t.r(CX + x + i, 16, 1, 26, O[[6, 5, 3, 1][i]]); t.r(CX - 34, 15, 69, 2, O[5]).r(CX - 34, 15, 40, 1, O[7]).r(CX - 34, 17, 69, 1, O[1]);
  for (let j = 0; j < 15; j++) { const w = Math.round(33 * (j / 15) ** 1.3); for (let x = -w; x <= w; x++) { const v = lum(x / (w + 0.5)); t.px(CX + x, j, [0.25, -0.5, 0.75].some((q) => Math.abs(x / (w + 0.5) - q) * w < 0.6) ? 'E' : v > 0.72 ? 'H' : v > 0.45 ? 'G' : 'F'); } }
  // la clé du ressort et le peigne
  const kx = CX + 66, ky = 180; t.r(kx, ky - 3, 16, 6, S[3]).r(kx, ky - 3, 16, 2, S[5]); for (const d of [-1, 1]) { t.disque(kx + 20, ky + d * 11, 9, O[1]).disque(kx + 20, ky + d * 11, 8, O[4]).disque(kx + 19, ky + d * 11 - 1, 6, O[5]); t.disque(kx + 20, ky + d * 11, 4, c[4]).anneau(kx + 20, ky + d * 11, 4, 1, O[2]); } t.b(kx + 14, ky - 5, 12, 10, O[4], O[7], O[2], O[1]);
  for (let i = 0; i < 12; i++) t.r(CX - 86, 160 + i * 3, 24, 2, S[4]).r(CX - 86, 160 + i * 3, 24, 1, S[6]); t.b(CX - 98, 155, 13, 46, S[2], S[5], S[1]).r(CX - 98, 200, 13, 28, K[2]).r(CX - 98, 200, 3, 28, K[4]);
  t.plan = 0; ecume(t, CX - 104, CX + 90, 226, m.M); for (const [x, y, r] of [[-60, 18, 3], [62, 14, 2], [-100, 76, 2], [102, 60, 3]]) eclat(t, CX + x, y, r, O[7], O[5]); return t;
}

/** La Harpe : un grand mât habité, d'où descendent des cordes de lumière. */
export function harpe(moment) {
  const t = toile(), m = decor(t, moment, { astres: { nuit: [CX + 62, 116, 34], jour: [CX + 62, 112, 24], soir: [CX + 58, 168, 30], aube: [CX + 58, 174, 26] }, reflets: [[CX - 30, 40, O[4], O[6]]] }), clair = moment === 'jour' || moment === 'aube'; t.plan = 1;
  const xg = -36, console_ = (x) => { const k = borne((x + 6) / 116, 0, 1); return 12 + 118 * k ** 1.7 - 16 * Math.sin(k * Math.PI); };
  for (let i = 0; i < 13; i++) { const x = 10 + i * 7; for (let y = Math.round(console_(x)) + 5; y < 200; y++) t.px(CX + x, y, clair ? O[y % 40 < 12 ? 5 : i % 4 ? 3 : 2] : i % 4 === 0 ? (y % 40 < 14 ? 'h' : 'τ') : y % 36 < 10 + i ? 'τ' : 'σ'); }
  // le pilier au bout, puis le mât de verre
  fut(t, 108, 132, 202, (y) => 7 + (y - 132) * 0.05, (u, s, j) => ton(j % 17 < 3 ? O : S, borne(metal(u) - (j % 17 === 2 ? 0.3 : 0.05), 0, 1)));
  fut(t, xg, 24, 202, (y) => 31 + 12 * ((y - 24) / 178) ** 1.6, (u, s, j, y) => { const n = 8, q = (z) => Math.asin(borne(u + z / 38, -1, 1)) / Math.PI * n + 40, saut = (e) => Math.floor(q(0) + e) !== Math.floor(q(1) + e), v = metal(u), g = borne(Math.round(v * 3.4 - 0.2) + (mod(s + y * 0.6, 46) < 9 ? 1 : 0), 0, 4); return saut(0) ? S[u < -0.2 ? 3 : 1] : saut(y / 13) || saut(-y / 13) ? V[Math.max(0, g - 1)] : V[g]; });
  six(t, [0, 1, 2, 3, 4, 5].map((i) => [xg, 27 + i * 29, i > 3 ? 46 : 44, 22]), 'hublot', [['0', '0'], [O[7], O[5]], [O[2], O[1]]]);
  for (let i = 0; i < 7; i++) { const y = 22 + i * 29, r = Math.round(34 + 12 * ((y - 22) / 178) ** 1.6); tambour(t, CX + xg, y, y + 3, r, 2, (u, s, j) => ton(O, borne(metal(u) + [0.3, 0, -0.45][j], 0, 1))); }
  cone(t, xg, 22, 26, 22, S, 1.5);
  for (let x = -12; x <= 116; x++) { const y = console_(x), e = 9 + 3 * Math.sin(borne((x + 6) / 116, 0, 1) * Math.PI); for (let j = 0; j < e; j++) t.px(CX + x, Math.round(y) + j, j < 2 ? O[7 - j] : j < e * 0.35 ? O[5] : j < e * 0.6 ? O[4] : j < e - 1 ? O[3] : O[1]); if (mod(x - 3, 7) === 0 && x > 8 && x < 98) t.r(CX + x, Math.round(y) + 3, 2, 3, S[6]); }
  t.disque(CX + 118, 130, 10, O[1]).disque(CX + 118, 130, 9, O[5]).anneau(CX + 118, 130, 9, 1, O[7], -3.2, 0).disque(CX + 118, 130, 5, O[2]).disque(CX + 118, 130, 3, O[5]);
  socle(t, CX + 34, 200, 220, 98, 104, { bombe: 5, arche: 34 }); t.plan = 0; ecume(t, CX - 76, CX + 139, 225, m.M); for (const [x, y, r] of [[32, 70, 2], [70, 60, 3], [46, 150, 3], [-96, 60, 2], [-90, 130, 2]]) eclat(t, CX + x, y, r, clair ? O[6] : 'h', clair ? O[5] : 'τ'); return t;
}

/** La Pile : une tour de livres géants, un étage par livre, coiffée d'un livre ouvert. */
export function pile(moment) {
  const t = toile(), m = decor(t, moment, { sol: 'prairie' }); t.plan = 1; t.r(CX - 74, 214, 150, 3, G.herbe[1]);
  const livre = (x, y, l, h, P, tranche) => { const e = l >> 1; forme(t, x - e, x + e, y, y + h, (px, py) => {
    const u = (px - x) / (e + 0.5), j = py - y, v = 0.62 - 0.34 * u, bord = j < 3 || j >= h - 3;
    if (tranche && !bord) return Math.abs(px - x) > e - 4 ? (px > x ? null : ton(P, 0.55)) : ton(C, 0.86 - 0.3 * Math.max(0, u) - (j % 3 === 0 ? 0.2 : 0) - (j < 5 ? 0.25 : 0));
    if (tranche) return ton(P, v + (j === 0 || j === h - 3 ? 0.28 : j === 2 || j === h - 1 ? -0.3 : 0));
    const coin = Math.min(j, h - 1 - j); if (Math.abs(px - x) > e - [3, 1, 1, 0][Math.min(3, coin)]) return null; if (j === 0) return ton(P, v + 0.35); if (j === h - 1) return P[0];
    if ([-0.87, 0.85].some((k) => Math.abs(u - k) < 4 / e)) return ton(O, metal(u) + (j < 3 ? 0.15 : 0) - (Math.abs(mod(px, 5)) < 1 ? 0.25 : 0)); return ton(P, v - (j > h - 5 ? 0.18 : 0) + (h2(px >> 1, j >> 1) > 0.9 ? 0.08 : 0)); }); };
  const LIVRES = [[3, 28, 74, E], [-5, 60, 84, I, 1], [5, 92, 80, K], [-3, 124, 92, U, 1], [6, 156, 94, I], [-1, 187, 112, U]]; [...LIVRES].reverse().forEach(([x, y, l, P, tr]) => livre(x, y, l, y > 180 ? 29 : 32, P, tr));
  six(t, LIVRES.map(([x, y]) => [x, y + 4, 44, y > 180 ? 22 : 24]), 'hublot', [['0', '0'], [O[7], O[5]], [O[1], O[0]]]);
  for (let x = -50; x <= 50; x++) { const k = Math.abs(x) / 50, y = Math.round(4 + 25 * k ** 1.15 - 3 * Math.sin(k * Math.PI)), g = x < 0; for (let j = 0; j < 9; j++) t.px(CX + 3 + x, y + j, j < 3 ? ton(U, (g ? 0.72 : 0.42) + (j === 0 ? 0.25 : j === 2 ? -0.2 : 0)) : j < 8 ? ton(C, (g ? 0.88 : 0.6) - (j % 2 ? 0.16 : 0)) : '0'); }
  forme(t, -29, 35, 12, 28, (x, y) => (y > 12 + 25 * (Math.abs(x - 3) / 50) ** 1.15 ? ton(C, 0.62 - 0.25 * (x - 3) / 32) : null)); t.disque(CX + 3, 21, 4, O[4]); t.plan = 2; t.disque(CX + 3, 21, 3, m.feux ? 'w' : V[4]); t.plan = 1;
  for (const [x, y, h, P] of [[-42, 118, 34, U], [38, 54, 30, I], [40, 182, 26, E]]) for (let i = 0; i < 7; i++) for (let j = 0; j < h - (i < 4 ? i : 6 - i) + 3; j++) t.px(CX + x + i, y + j, ton(P, i < 2 ? 0.8 : i > 4 ? 0.35 : 0.6));
  for (const dx of [0, 10]) for (let j = 0; j < 62; j++) t.r(CX + 66 + dx - Math.round(j * 0.16) + 2, 154 + j, 2, 1, dx ? B[3] : B[5]); for (let j = 4; j < 62; j += 7) t.r(CX + 69 - Math.round(j * 0.16), 154 + j, 9, 2, B[4]);
  t.s(CX - 47, 51, '..N...N....\n..NN.NN....\n..NNNNN....\n..NwNwN....\n..NNNNN....\n...NNNNN...\n...NNNNNN..\n...NNNNNN.N\n...N.N.NNN.'.replaceAll('N', 'a')); touffes(t, CX - 100, CX + 100, 218); t.plan = 0; return t;
}

/** Le Grand Arbre : un fût géant, des passerelles à chaque étage, la cime tout en haut. */
export function arbre(moment) {
  const t = toile(), m = decor(t, moment, { sol: 'prairie' }); t.plan = 1; const fe = [E[5], E[4], E[3], E[2]], fond = [E[3], E[2], E[2], E[1]], masse = (l, tons) => t.nuage(l.map(([x, y, r]) => [CX + x, y, r]), tons);
  masse([[-52, 44, 17], [-36, 22, 20], [0, 10, 24], [38, 22, 20], [54, 46, 17], [0, 40, 34]], fond);
  masse([[62, 96, 14], [76, 104, 10], [-60, 130, 14], [-74, 138, 10]], fond);
  for (const [x0, y0, x1, y1] of [[24, 118, 62, 104], [-26, 152, -62, 138]]) for (let i = 0; i < 7; i++) t.ligne(CX + x0, y0 + i, CX + x1, y1 + Math.round(i * 0.5), i < 1 ? B[5] : i < 4 ? B[4] : B[2]);
  const Rt = (y) => 29 + 5 * borne((y - 60) / 100, 0, 1) + 38 * borne((y - 152) / 64, 0, 1) ** 1.3, rac = (x, y) => (y > 204 ? 8 * Math.sin(x * 0.13 + 1) * ((y - 204) / 16) : 0);
  forme(t, -86, 86, 40, 222, (x, y) => { const r = Rt(y) + rac(x, y); if (Math.abs(x) > r) return null; const u = x / r, onde = Math.sin(u * 11 + Math.sin(y * 0.045 + u * 3) * 1.6); return ton(B, lum(u) * 0.72 + (onde > 0.82 ? 0.16 : onde < -0.72 ? -0.2 : 0) + (h2(x >> 1, y >> 3) > 0.88 ? 0.08 : 0)); });
  six(t, [[0, 31, 42, 27], [0, 68, 44, 27], [0, 105, 44, 27], [0, 142, 44, 27], [-28, 183, 46, 28], [28, 183, 46, 28]], 'rond', [['0', '0'], [B[6], B[4]], [B[1], B[0]]]);
  masse([[-50, 34, 11], [-40, 14, 13], [-16, 6, 13], [14, 5, 13], [40, 14, 13], [52, 36, 11], [-36, 52, 9], [37, 54, 9], [-30, 38, 6], [30, 38, 6], [0, 18, 9]], fe); masse([[58, 90, 9], [74, 98, 7], [-56, 124, 9], [-72, 132, 7]], fe);
  for (const [y, r] of [[62, 42], [99, 45], [136, 46], [174, 60]]) balcon(t, 0, y, r, B, 3);
  // les escaliers, d'un balcon au suivant
  for (const [x0, y0, x1, y1] of [[-92, 214, -60, 178], [58, 172, 40, 140], [-44, 134, -42, 103], [44, 98, 40, 66]]) { const n = Math.round((y0 - y1) / 4); for (let i = 0; i <= n; i++) { const x = Math.round(mix(x0, x1, i / n)), y = Math.round(mix(y0, y1, i / n)); t.r(CX + x - (x < 0 ? 8 : 0), y, 9, 2, B[5]).r(CX + x - (x < 0 ? 8 : 0), y, 9, 1, B[6]).r(CX + x - (x < 0 ? 8 : 0), y + 2, 9, 1, B[1]); } }
  for (const [x, y] of [[-38, 68], [38, 68], [-40, 106], [40, 106], [-40, 143], [40, 143], [-54, 182], [54, 182], [68, 114], [-68, 148]]) lampion(t, CX + x, y + 2); masse([[-88, 220, 9], [-74, 224, 7], [84, 220, 10], [72, 224, 7]], fe); touffes(t, CX - 120, CX + 130, 220);
  t.plan = 0; if (m.feux) for (let i = 0; i < 30; i++) t.px(CX - 140 + Math.round(270 * h2(i, 81)), 90 + Math.round(122 * h2(i, 83)), i % 3 ? 'w' : 'x'); return t;
}

/** La Tortue : une tour voyageuse, plantée sur le dos d'une tortue géante. */
export function tortue(moment) {
  const t = toile(), m = decor(t, moment, { astres: { jour: [170, 40, 17], nuit: [180, 56, 26], soir: [120, 184, 24], aube: [120, 188, 20] } }); t.plan = 1; const D = 44;
  t.poly([[CX + 78, 196], [CX + 126, 204], [CX + 134, 214], [CX + 100, 218], [CX + 68, 212]], E[2]).poly([[CX + 80, 197], [CX + 124, 205], [CX + 100, 210]], E[3]);
  forme(t, -196 + D, -96 + D, 128, 216, (X, y) => { const x = X - D, cou = x > -168 && Math.abs(y - (184 - (x + 168) * -0.08 + 12 * Math.sin((x + 168) / 46))) < 15 + (x + 168) * 0.06, tx = (x + 168) / 27, ty = (y - 172) / 20, tete = tx * tx + ty * ty < 1; if (!cou && !tete) return null; const e = h2((x + 300) >> 2, y >> 2); return ton(E, (tete ? 0.62 - ty * 0.3 - tx * 0.12 : 0.5 - (y - 184) / 60) + (e > 0.78 ? 0.13 : e < 0.14 ? -0.12 : 0)); });
  const hx = CX + D; t.disque(hx - 180, 167, 5, '0').disque(hx - 180, 167, 4, 'x').disque(hx - 181, 167, 2, '0').px(hx - 182, 166, 'h').r(hx - 186, 160, 12, 2, E[1]).ligne(hx - 194, 179, hx - 176, 182, E[0]).ligne(hx - 176, 182, hx - 170, 179, E[0]);
  const A = 102, Y0 = 138, Y1 = 200; forme(t, -A, A, Y0, Y1, (x, y) => { const q = (Y1 - y) / (Y1 - Y0), r = A * Math.sqrt(borne(1 - q ** 2, 0, 1)) ** 0.86; if (Math.abs(x) > r) return null; const u = x / r, rg = Math.floor(q * 2.4), k = Math.asin(u) * 2.4 + (rg % 2) * 0.5, f = Math.abs(k - Math.round(k)), g = q * 2.4 - rg, v = lum(u) * 0.62 + 0.2 * q; return ton(K, v + (f > 0.45 || g < 0.09 ? -0.28 : f > 0.39 || g < 0.17 ? 0.2 : (h2(Math.round(k) + 9, rg) - 0.5) * 0.12)); });
  tambour(t, CX, 194, 205, A + 4, 6, (u, s, j) => ton(K, metal(u) + (j < 2 ? 0.25 : j > 8 ? -0.4 : mod(s, 18) < 1.5 ? -0.25 : -0.02)));
  // la tour : crépi clair, colombages, un auvent de tuiles à chaque étage
  fut(t, 0, 32, 158, (y) => 28 + (y - 32) * 0.035, (u) => ton(C, borne(lum(u) * 1.02, 0.15, 1))); for (const u of [-0.98, 0.9]) for (let y = 32; y < 158; y++) { const r = 28 + (y - 32) * 0.035; t.r(CX + Math.round(u * r), y, 3, 1, u < 0 ? B[4] : B[2]); }
  const auvent = (y, r0, r1) => { for (let j = 0; j < 9; j++) { const w = Math.round(mix(r0, r1, (j / 8) ** 0.8)); for (let x = -w; x <= w; x++) t.px(CX + x, y + j + Math.round(2 * Math.sqrt(1 - (x / (w + 0.5)) ** 2)), ton(U, borne(lum(x / (w + 0.5)) * 0.95 - (j % 4 === 3 ? 0.2 : 0) - (mod(x + (j >> 2) * 3, 6) === 0 ? 0.1 : 0), 0.08, 0.95))); } };
  six(t, [[0, 39, 42, 25], [0, 77, 42, 25], [0, 115, 44, 26], [-54, 163, 40, 26], [0, 160, 46, 28], [54, 163, 40, 26]], 'rond', cadreDe(O)); auvent(66, 30, 40); auvent(104, 31, 42); auvent(144, 33, 46);
  cone(t, 0, 36, 40, 34, U, 1.15); t.r(CX, 0, 1, 5, B[5]).s(CX + 1, 0, 'www..\nwwwww\nwww..');
  for (const [x, y, r] of [[-46, 152, 7], [-56, 156, 6], [48, 152, 7], [58, 156, 6], [-84, 172, 6], [86, 172, 6]]) t.nuage([[CX + x, y, r]], [E[6], E[5], E[4], E[3]]); palmier(t, 64, 158, 30); palmier(t, -74, 160, 24);
  t.poly([[CX - 90, 197], [CX - 62, 200], [CX - 72, 214], [CX - 124, 226], [CX - 146, 222], [CX - 124, 208]], E[3]).poly([[CX - 90, 197], [CX - 74, 199], [CX - 114, 212], [CX - 142, 220], [CX - 124, 208]], E[4]);
  t.plan = 0; ecume(t, CX - 166, CX - 88, 206, m.M); ecume(t, CX - 96, CX + 136, 211, m.M); ecume(t, CX - 64, CX + 96, 218, m.M); for (const [x, y] of [[-110, 60], [-96, 52], [96, 60]]) t.s(CX + x, y, m.feux ? 'h...h\n.h.h.\n..h..' : 'b...b\n.b.b.\n..b..'); return t;
}

/** L'Île volante : une tour de pierre claire, enracinée dans un rocher qui flotte. */
export function ile(moment) {
  const t = toile(), m = decor(t, moment, { sol: 'nuages', rayons: true, astres: { jour: [180, 44, 17], nuit: [190, 60, 26] } }); t.plan = 1; const Z = G.herbe;
  const roc = (cx, y0, l, h, g) => forme(t, cx - l - 4, cx + l + 4, y0, y0 + h, (x, y) => { const k = (y - y0) / h, r = l * (1 - k ** 1.8) ** 0.8 + (4 * Math.sin(y * 0.33 + g) + 2 * Math.sin(y * 0.9 + g)) * (0.3 + k), u = (x - cx) / r; if (Math.abs(u) > 1) return null; const f = Math.floor((x - cx) / 13 + Math.sin(y * 0.06 + g) * 1.2 + 40), n = h2(f, Math.floor((y + f * 7) / 17) + g); return ton(R, lum(u) * 0.62 + (n - 0.5) * 0.3 - k * 0.12); });
  roc(0, 138, 78, 90, 2); roc(-112, 126, 18, 30, 5); roc(104, 104, 14, 24, 9);
  for (const [x, y, h] of [[-20, 208, 13], [18, 210, 12], [-52, 184, 11], [52, 186, 11]]) t.poly([[CX + x - 4, y], [CX + x + 4, y], [CX + x, y + h]], G.neonB[2]).poly([[CX + x - 4, y], [CX + x, y], [CX + x, y + h]], G.neonB[3]);
  const pelouse = (cx, y, l, e) => { for (let x = -l; x <= l; x++) { const b = Math.round(e * Math.sqrt(1 - (x / (l + 1)) ** 2)), d = 3 + Math.round(6 * h2((x + 300) >> 2, 7)); for (let j = -b; j < b + d; j++) t.px(CX + cx + x, y + j, ton(Z, 0.72 - 0.25 * x / l + (j < b ? (h2(x, j) > 0.9 ? 0.14 : 0) : -0.2 - 0.04 * (j - b)))); } }; pelouse(0, 138, 80, 6); pelouse(-112, 127, 20, 3); pelouse(104, 105, 16, 2);
  for (const [x0, y0, x1, y1] of [[-78, 146, -96, 134], [78, 144, 94, 112]]) for (let i = 0; i <= 9; i++) t.r(CX + Math.round(mix(x0, x1, i / 9)), Math.round(mix(y0, y1, i / 9) + 6 * Math.sin(i / 9 * Math.PI)), 2, 2, i % 2 ? S[3] : S[1]);
  for (const [x, y, r] of [[-58, 120, 10], [-44, 126, 7], [62, 122, 9], [-114, 112, 9], [106, 94, 7]]) { t.r(CX + x - 1, y + 4, 3, 13, B[3]); t.nuage([[CX + x, y, r], [CX + x - Math.round(r * 0.7), y + 4, Math.round(r * 0.6)], [CX + x + Math.round(r * 0.7), y + 4, Math.round(r * 0.6)]], [E[6], E[5], E[4], E[3]]); }
  // la tour de pierre claire, sa tourelle et ses toits bleus
  const pierre = (u, s, j) => ton(C, borne(lum(u) * 1.0 - (j % 6 === 5 ? 0.13 : mod(s + (Math.floor(j / 6) % 2) * 6, 12) < 1 ? 0.12 : h2(Math.floor(s / 12), Math.floor(j / 6)) > 0.8 ? 0.06 : 0), 0.12, 1));
  fut(t, 37, 66, 112, (y) => (y < 98 ? 11 : 11 - (y - 98) * 0.75), pierre); cone(t, 37, 66, 16, 27, I, 1.2); t.plan = 2; t.r(CX + 36, 76, 4, 10, m.feux ? 'w' : V[3]); t.plan = 1;
  fut(t, 0, 34, 140, (y) => 28 + 5 * ((y - 34) / 106) ** 2, pierre); balcon(t, 0, 67, 34, R); balcon(t, 0, 102, 36, R);
  cone(t, 0, 37, 38, 35, I, 1.15); t.r(CX, 0, 1, 5, O[5]).s(CX + 1, 0, 'CCC..\nCCCCC\nCCC..');
  six(t, [[0, 38, 42, 25], [0, 73, 42, 26], [0, 109, 44, 26], [-27, 150, 44, 28], [27, 150, 44, 28], [0, 186, 42, 27]], 'rond', [['0', '0'], [R[7], R[5]], [R[2], R[1]]]);
  for (const [x, y1] of [[-70, 212], [66, 204]]) for (let y = 140; y < y1; y++) for (let i = 0; i < 6; i++) { const f = (y - 140) / (y1 - 140); if (f > 0.7 && h2(i, y) < (f - 0.7) * 3) continue; t.px(CX + x + i, y, i === 0 || h2(i, (y + i * 5) >> 2) > 0.62 ? 'h' : h2(i + 9, y >> 3) > 0.5 ? V[3] : V[4]); }
  t.plan = 0; const f = m.feux ? [7, 6, 5, 4] : [7, 7, 6, 5]; mousse(t, [[-256, 238, 30], [-206, 242, 32], [-158, 238, 28], [-108, 243, 33], [-56, 239, 29], [-8, 243, 32], [42, 238, 28], [92, 243, 33], [144, 239, 29], [194, 243, 32], [244, 238, 28], [292, 244, 29], [340, 248, 27], [388, 250, 28], [436, 243, 26], [482, 239, 30], [520, 236, 26]], 2, f.map((k) => m.C[k])); return t;
}

/** La Fusée : longue et fine, retenue par son portique. */
export function fusee(moment) {
  const t = toile(), m = decor(t, moment, { sol: 'prairie' }); t.plan = 1; const N = G.beton, px = CX + 78;
  for (let y = 14; y < 208; y++) { for (const [d, c] of [[0, U[4]], [1, U[2]], [20, U[3]], [21, U[1]]]) t.px(px + d, y, c); const z = mod(y - 14, 19); t.px(px + 1 + z, y, U[3]).px(px + 20 - z, y, U[2]); if (z === 0) t.r(px, y, 22, 2, U[4]); } t.r(px - 3, 10, 28, 4, U[3]).r(px - 3, 10, 28, 1, U[5]).r(px + 10, 0, 1, 10, S[3]);
  for (const y of [56, 92, 128]) t.r(CX + 30, y, 50, 4, N[4]).r(CX + 30, y, 50, 1, N[5]).r(CX + 30, y + 3, 50, 1, N[1]);
  for (const k of [-1, 1]) { t.poly([[CX + k * 48, 160], [CX + k * 76, 190], [CX + k * 76, 214], [CX + k * 48, 204]], k < 0 ? U[4] : U[2]).poly([[CX + k * 48, 168], [CX + k * 70, 191], [CX + k * 70, 204], [CX + k * 48, 197]], k < 0 ? U[3] : U[1]); t.ligne(CX + k * 48, 160, CX + k * 76, 189, k < 0 ? U[6] : U[3]); }
  const Rc = (y) => (y < 44 ? 31 * borne(1 - ((44 - y) / 42) ** 2, 0, 1) ** 0.8 : y < 146 ? 31 : y < 162 ? 31 + 21 * ((y - 146) / 16) ** 1.3 : y > 200 ? 52 - (y - 200) * 0.6 : 52);
  fut(t, 0, 2, 210, Rc, (u, s, j, y) => { const v = metal(u); if (y < 24) return ton(U, v * 0.95 - (y === 23 ? 0.3 : 0)); if (y < 27 || (y > 143 && y < 147) || (y > 198 && y < 202)) return ton(O, v + (mod(y, 4) === 0 ? 0.2 : 0)); if (y >= 147 && y < 162) return ton(U, v * 0.92); const joint = mod(s + 400, 24) < 1; return ton(C, borne(v * 0.98 + 0.04 - (joint ? 0.25 : 0), 0.12, 1)); });
  for (const y of [59, 95, 131]) for (let x = -31; x <= 31; x++) t.r(CX + x, y + Math.round(2 * Math.sqrt(1 - (x / 32) ** 2)), 1, 3, ton(mod(x + 60, 12) < 6 ? U : C, metal(x / 32) * 0.9));
  t.r(CX, 0, 1, 6, O[5]); six(t, [[0, 31, 40, 24], [0, 67, 42, 24], [0, 103, 42, 24], [0, 138, 42, 22], [-25, 168, 40, 26], [25, 168, 40, 26]], 'hublot', [['0', '0'], [S[6], S[4]], [S[1], S[0]]]);
  t.plan = 0; mousse(t, [[CX - 128, 229, 9], [CX - 104, 224, 13], [CX - 78, 219, 16], [CX - 48, 224, 13], [CX - 18, 222, 14], [CX + 14, 224, 13], [CX + 44, 221, 14], [CX + 74, 222, 15], [CX + 100, 219, 14], [CX + 122, 226, 10]], 4, [m.C[7], m.C[6], m.C[5], m.C[4]]); t.plan = 1; touffes(t, CX - 170, CX - 116, 222); t.plan = 0; return t;
}

/** Le Néon : un gratte-ciel de blocs décalés. */
export function neon(moment) {
  const t = toile(), m = decor(t, moment, { sol: 'ville', astres: { jour: [186, 40, 17] } }); t.plan = 1; const N = G.beton, A = G.neonA, Q = G.neonB, vif = (f) => { t.plan = m.feux ? 3 : 1; f(); t.plan = 1; };
  const bloc = (x, y, l, h) => { t.r(CX + x, y, l, h, N[2]).r(CX + x, y, l, 2, N[5]).r(CX + x, y, 3, h, N[4]).r(CX + x + Math.round(l * 0.72), y + 2, Math.round(l * 0.28), h - 2, N[1]).r(CX + x, y + h - 3, l, 3, N[0]); for (let yy = y + 6; yy < y + h - 4; yy += 6) t.r(CX + x + 4, yy, l - 6, 1, N[3]); };
  bloc(-100, 150, 30, 58); bloc(74, 132, 32, 76); for (const [x0, y0, n, g] of [[-95, 157, 4, 3], [80, 140, 4, 8]]) for (let y = y0; y < 200; y += 8) for (let i = 0; i < n; i++) if (h2(i + g, y) > 0.35) vif(() => t.r(CX + x0 + i * 6, y, 4, 4, m.feux ? (h2(i, y) > 0.8 ? A[3] : h2(i, y) < 0.2 ? Q[3] : 'w') : V[3]));
  bloc(-22, 18, 44, 190); bloc(-32, 28, 58, 34); bloc(-24, 65, 60, 34); bloc(-34, 102, 58, 34); bloc(-26, 139, 62, 33); bloc(-58, 175, 114, 33);
  const cadre = (P) => [['0', '0'], [P[4], P[3]], [P[1], P[0]]]; t.plan = m.feux ? 3 : 1; six(t, [[-3, 33, 44, 23], [6, 70, 44, 23], [-5, 107, 44, 23], [5, 144, 46, 22], [-29, 179, 46, 23], [27, 179, 46, 23]], 'hublot', (i) => cadre(i % 2 ? Q : A)); t.plan = 1;
  const enseigne = (x, y, h, P, g) => { t.r(CX + x, y, 13, h, '0'); vif(() => { t.r(CX + x + 1, y + 1, 11, 1, P[3]).r(CX + x + 1, y + h - 2, 11, 1, P[3]).r(CX + x + 1, y + 1, 1, h - 2, P[3]).r(CX + x + 11, y + 1, 1, h - 2, P[2]); for (let j = y + 5, k = 0; j < y + h - 9; j += 9, k++) for (let a = 0; a < 6; a++) for (let b = 0; b < 3; b++) if (h2(a + k * 7 + g, b) > 0.42) t.px(CX + x + 4 + b, j + a, P[4]).px(CX + x + 8 - b, j + a, P[4]); }); }; enseigne(27, 26, 38, A, 3); enseigne(-39, 62, 40, Q, 11); enseigne(37, 128, 46, Q, 19); enseigne(-48, 128, 46, A, 7);
  // la flèche et son écran
  t.r(CX - 14, 10, 28, 9, N[3]).r(CX - 14, 10, 28, 1, N[5]).r(CX - 2, 0, 3, 11, N[4]); vif(() => { t.r(CX - 2, 0, 3, 2, 'C').r(CX - 11, 13, 22, 3, A[2]).r(CX - 11, 13, 22, 1, A[4]); for (const [x, y, l, P] of [[-30, 63, 56, A], [-22, 100, 56, Q], [-32, 137, 54, A], [-24, 173, 58, Q], [-56, 206, 110, A]]) t.r(CX + x, y, l, 1, P[3]).r(CX + x, y + 1, l, 1, P[1]); });
  for (const [x, y, k, P] of [[-120, 84, 1, A], [-146, 120, -1, Q], [88, 62, 1, Q]]) { t.r(CX + x, y, 14, 4, N[4]).r(CX + x + 3, y - 3, 7, 3, V[3]).r(CX + x, y + 3, 14, 1, N[0]); vif(() => t.r(CX + x + (k > 0 ? -16 : 14), y + 1, 16, 1, P[3]).r(CX + x + (k > 0 ? -10 : 14), y + 2, 10, 1, P[2])); }
  if (m.feux) { t.plan = 3; for (let i = 0; i < 46; i++) t.r(CX - 80 + Math.round(170 * h2(i, 91)), 209 + Math.round(20 * h2(i, 93)), 3 + Math.round(8 * h2(i, 95)), 1, [A[3], Q[3], A[2], Q[2]][i % 4]); } t.plan = 0; return t;
}

/** La Pagode : cinq étages, cinq toits relevés, et une longue flèche. */
export function pagode(moment) {
  const t = toile(), m = decor(t, moment, { sol: 'prairie', astres: { jour: [186, 42, 17], soir: [180, 176, 26], nuit: [200, 60, 28] } }); t.plan = 1;
  const toit = (y, r, h, ep) => { for (let x = -r; x <= r; x++) { const k = Math.abs(x) / r, releve = 8 * k ** 4, bas = y + h - releve, sommet = y + h * borne((k - ep) / (1 - ep), 0, 1) ** 0.62 * 0.8 - releve * 0.9; for (let j = Math.round(sommet); j < bas; j++) { const q = mod(x, 5); t.px(CX + x, j, ton(I, 0.62 - 0.28 * x / r + (j < sommet + 1 ? 0.3 : 0) - (q === 0 ? 0.24 : 0) - (j > bas - 3 ? 0.16 : 0))); } t.px(CX + x, Math.round(bas), O[x < 0 ? 5 : 4]).px(CX + x, Math.round(bas) + 1, '0'); } for (const k of [-1, 1]) t.r(CX + k * r - 1, y + h - 11, 3, 4, O[5]).px(CX + k * r, y + h - 12, O[6]); };
  const etage = (y, h, r, n) => { for (let x = -r; x <= r; x++) t.r(CX + x, y, 1, h, ton(C, 0.92 - 0.5 * ((x + r) / (2 * r)) ** 1.3)); for (let i = 0; i <= n; i++) { const x = Math.round(-r + i * (2 * r - 4) / n); t.r(CX + x, y, 5, h, U[3]).r(CX + x, y, 1, h, U[5]).r(CX + x + 4, y, 1, h, U[1]); } };
  for (const [y, r] of [[207, 76], [215, 88]]) { t.r(CX - r, y, 2 * r, 9, R[4]).r(CX - r, y, 2 * r, 2, R[6]).r(CX + Math.round(r * 0.5), y + 2, Math.round(r * 0.5), 7, R[3]); for (let x = -r; x < r; x += 14) t.r(CX + x, y + 2, 1, 7, R[2]); } for (let j = 0; j < 5; j++) t.r(CX - 16 - j * 2, 206 + j * 4, 32 + j * 4, 4, R[5]).r(CX - 16 - j * 2, 206 + j * 4, 32 + j * 4, 1, R[7]);
  etage(174, 33, 57, 2); etage(138, 30, 33, 1); etage(102, 30, 31, 1); etage(66, 30, 30, 1); etage(32, 28, 29, 1);
  six(t, [[0, 35, 42, 21], [0, 70, 42, 22], [0, 106, 42, 22], [0, 142, 44, 22], [-28, 179, 44, 25], [28, 179, 44, 25]], 'hublot', [['0', '0'], [U[5], U[4]], [U[1], U[0]]]);
  toit(160, 78, 13, 0.5); toit(125, 60, 12, 0.56); toit(89, 55, 12, 0.56); toit(54, 51, 12, 0.56); toit(17, 47, 15, 0.05);
  t.r(CX - 1, 0, 3, 20, O[4]).r(CX - 1, 0, 1, 20, O[6]); for (const [y, r] of [[15, 6], [11, 5], [7, 4], [3, 3]]) t.r(CX - r, y, 2 * r + 1, 2, O[5]).r(CX - r, y, r, 1, O[7]);
  for (const [x, y] of [[-70, 170], [70, 170], [-53, 134], [53, 134], [-48, 98], [48, 98], [-44, 63], [44, 63], [-40, 29], [40, 29]]) { t.r(CX + x, y - 3, 1, 3, '0'); t.plan = 2; t.disque(CX + x, y + 2, 3, 'B').r(CX + x - 1, y, 3, 5, 'C').r(CX + x, y + 1, 1, 3, m.feux ? 'w' : 'D'); t.plan = 1; t.r(CX + x - 1, y - 1, 3, 1, O[5]).r(CX + x, y + 6, 1, 2, U[4]); }
  const cerisier = (x, y, s) => { for (let i = 0; i < 5; i++) t.ligne(CX + x + i, y, CX + x + 3 * s + i, y - 24, i < 2 ? B[4] : B[2]); t.nuage([[CX + x - 12 * s, y - 32, 11], [CX + x + 4 * s, y - 38, 14], [CX + x + 18 * s, y - 30, 11], [CX + x + 2, y - 26, 9]], ['Ձ', 'Ղ', 'Ղ', 'Ճ']); }; cerisier(-108, 216, 1); cerisier(104, 218, -1);
  t.plan = 0; for (let i = 0; i < 30; i++) { const x = CX - 140 + Math.round(270 * h2(i, 41)), y = 90 + Math.round(130 * h2(i, 57)); t.px(x, y, i % 3 ? 'Ղ' : 'Ձ').px(x + 1, y, 'Ձ'); } t.plan = 1; touffes(t, CX - 140, CX - 92, 222); touffes(t, CX + 92, CX + 140, 224); t.plan = 0; return t;
}

/** Le Champignon : un très haut pied habité, sous un grand chapeau. */
export function champignons(moment) {
  const t = toile(), m = decor(t, moment, { sol: 'prairie', astres: { jour: [180, 42, 17], nuit: [190, 58, 26] } }); t.plan = 1;
  const pied = (cx, y0, y1, r0, r1, p = 3) => fut(t, cx, y0, y1, (y) => mix(r0, r1, ((y - y0) / (y1 - y0)) ** p), (u, s, j, y) => ton(C, lum(u) * 0.92 - (Math.sin(u * 11 + y * 0.03) > 0.86 ? 0.14 : 0) - (j < 6 ? 0.2 : 0)));
  const chapeau = (cx, yb, rx, h, P, pois) => { forme(t, cx - rx, cx + rx, yb - 4, yb + 10, (x, y) => { const u = (x - cx) / (rx * 0.94), e = rx * 0.1 * Math.sqrt(borne(1 - u * u, 0, 1)); return Math.abs(u) > 1 || y > yb + e ? null : ton(C, 0.5 - 0.2 * u - (mod(Math.round(u * 40), 4) === 0 ? 0.24 : 0)); });
    forme(t, cx - rx, cx + rx, yb - h, yb + 6, (x, y) => { const u = (x - cx) / rx, q = Math.sqrt(borne(1 - u * u, 0, 1)), v = (yb - y) / h; if (Math.abs(u) > 1 || y < yb - q ** 0.8 * h || y > yb + rx * 0.05 * q - 1) return null; const l = 0.16 + 0.42 * Math.sqrt(borne(1 - u * u - v * v * 0.9, 0, 1)) - 0.34 * u + 0.36 * v; for (const [a, b, r] of pois) { const dx = (u - a) / (r * Math.sqrt(1 - a * a * 0.7)), dy = (v - b) / (r * rx / h); if (dx * dx + dy * dy < 1) return ton(C, 0.5 + l * 0.55); } return ton(P, l); }); };
  // petits chapeaux en étagère le long du pied, puis les deux voisins
  chapeau(-34, 108, 24, 13, I, [[-0.5, 0.4, 0.13], [0, 0.6, 0.12]]); chapeau(36, 142, 25, 14, O.slice(1), [[0.5, 0.4, 0.13], [0.1, 0.6, 0.11]]); chapeau(-40, 172, 24, 13, U, [[-0.5, 0.4, 0.13], [0, 0.6, 0.12]]);
  pied(0, 66, 216, 28, 56, 4); chapeau(0, 64, 76, 60, U, [[-0.78, 0.2, 0.09], [0.8, 0.22, 0.08], [-0.52, 0.7, 0.1], [0.04, 0.88, 0.1], [0.56, 0.66, 0.1], [-0.52, 0.28, 0.06], [0.5, 0.3, 0.07]]);
  pied(-92, 186, 218, 9, 12, 2); chapeau(-92, 188, 24, 20, I, [[-0.5, 0.4, 0.14], [0.1, 0.7, 0.15], [0.6, 0.3, 0.12]]); pied(92, 178, 218, 10, 13, 2); chapeau(92, 180, 26, 23, O.slice(1), [[-0.5, 0.4, 0.14], [0.1, 0.7, 0.15], [0.6, 0.3, 0.12]]); t.plan = 2; for (const [x, y] of [[-92, 200], [92, 194]]) t.disque(CX + x, y, 4, m.feux ? 'w' : V[3]); t.plan = 1;
  six(t, [[0, 32, 44, 26], [0, 78, 42, 27], [0, 112, 42, 27], [0, 146, 42, 27], [-25, 183, 42, 27], [25, 183, 42, 27]], 'rond', [['0', '0'], [B[6], B[4]], [B[1], B[0]]]);
  for (const [x, y] of [[-58, 72], [-42, 74], [42, 74], [58, 72], [-48, 114], [50, 148], [-54, 178]]) lampion(t, CX + x, y);
  for (const [x, y, r, P] of [[-64, 218, 6, O], [-122, 220, 6, U], [66, 220, 5, I], [120, 220, 6, U]]) { t.r(CX + x - 1, y - 2, 3, 8, C[5]).r(CX + x + 1, y - 2, 1, 8, C[3]); for (let j = 0; j < r; j++) { const w = Math.round(r * Math.sqrt(1 - ((r - j) / (r + 0.5)) ** 2)); t.r(CX + x - w, y - r + j, 2 * w + 1, 1, P[3]).r(CX + x - w, y - r + j, w, 1, P[4]); } t.px(CX + x - 2, y - 4, 'h').px(CX + x + 2, y - 3, 'h'); }
  touffes(t, CX - 170, CX + 140, 221); t.plan = 0; if (m.feux) for (let i = 0; i < 40; i++) t.px(CX - 150 + Math.round(290 * h2(i, 31)), 90 + Math.round(122 * h2(i, 33)), i % 3 ? G.neonB[3] : G.neonB[4]); return t;
}

/** Le Sablier : deux sabliers l'un sur l'autre, sur un socle, dans une cage de laiton. */
export function sablier(moment) {
  const t = toile(), m = decor(t, moment, { sol: 'dunes', astres: { jour: [176, 40, 18], soir: [184, 172, 26] } }); t.plan = 1; const Q = G.sable;
  for (const [x, y, l] of [[150, 204, 40], [208, 206, 26]]) for (let j = 0; j < l; j++) t.r(x - j, y - l + j, j, 1, Q[3]).r(x, y - l + j, Math.round(j * 0.7), 1, Q[1]);
  const plateau = (y, r, h = 6) => tambour(t, CX, y, y + h, r, 3, (u, s, j) => ton(O, metal(u) + (j === 0 ? 0.35 : j === 1 ? 0.1 : j > h - 2 ? -0.5 : mod(s, 7) < 2 ? 0.25 : -0.1)));
  const colonne = (x, y0, y1, e, v0) => { for (let y = y0; y < y1; y++) for (let i = 0; i < e; i++) { const z = mod(y + i * 2, 10); t.px(CX + x + i, y, ton(O, metal((i + 0.5) / e * 2 - 1) * v0 - (z < 2 ? 0.35 : z < 4 ? -0.12 : 0))); } };
  for (const x of [-30, 27]) colonne(x, 26, 182, 4, 0.55);
  for (const y0 of [25, 103]) { const c = y0 + 38; for (let y = y0; y < y0 + 76; y++) { const d = Math.abs(y - c), r = 4 + 35 * borne(d / 15, 0, 1) ** 0.75 - (d > 33 ? (d - 33) * 1.5 : 0); for (let x = -Math.floor(r); x <= r; x++) { const u = x / (r + 0.5), sable = y > c ? y > c + 9 + 14 * (Math.abs(x) / 38) ** 1.4 : y > y0 + 12 + 6 * (1 - Math.abs(x) / 38); t.px(CX + x, y, Math.abs(x) > r - 2 ? V[u < 0 ? 5 : 3] : sable ? ton(Q, lum(u) * 0.75 + (h2(x, y) > 0.86 ? 0.12 : h2(x, y) < 0.1 ? -0.1 : 0)) : V[borne(Math.round(2.4 - u * 1.4 + (Math.abs(u + 0.7) < 0.07 ? 2 : 0)), 0, 5)]); } } tambour(t, CX, c - 2, c + 3, 9, 1, (u, s, j) => ton(O, metal(u) + [0.3, 0.1, 0, -0.2, -0.5][j])); }
  // le socle : grès taillé, puis le dôme
  fut(t, 0, 184, 218, (y) => 57 + (y > 211 ? 5 : 0), (u, s, j) => ton(Q, lum(u) * 0.85 - (j % 8 === 7 ? 0.18 : mod(s + (Math.floor(j / 8) % 2) * 9, 18) < 1 ? 0.15 : 0)));
  six(t, [[0, 31, 42, 21], [0, 74, 42, 20], [0, 109, 42, 21], [0, 152, 42, 20], [-27, 188, 44, 23], [27, 188, 44, 23]], 'hublot', cadreDe(O));
  for (const x of [-46, 41]) { colonne(x, 24, 184, 6, 0.95); for (const y of [30, 60, 90, 108, 138, 170]) t.r(CX + x - 1, y, 8, 3, O[4]).r(CX + x - 1, y, 8, 1, O[6]); }
  plateau(19, 50); plateau(98, 50); plateau(178, 62, 7); for (let j = 0; j < 14; j++) { const w = Math.round(38 * Math.sqrt(1 - ((14 - j) / 14.4) ** 2)); for (let x = -w; x <= w; x++) t.px(CX + x, 6 + j, ton(O, borne(metal(x / (w + 0.5)) - (mod(Math.round(x / (w + 0.5) * 24), 6) === 0 ? 0.3 : 0), 0, 1))); } t.r(CX, 0, 1, 7, O[6]).disque(CX, 4, 2, O[5]);
  for (const x of [-44, -22, 0, 22, 44]) t.disque(CX + x, 184, 1, G.neonB[2]).px(CX + x, 183, G.neonB[4]);
  for (const [x, y] of [[-104, 216], [96, 214]]) t.r(CX + x, y - 18, 5, 20, E[3]).r(CX + x, y - 18, 1, 20, E[5]).r(CX + x - 6, y - 13, 3, 8, E[3]).r(CX + x - 6, y - 7, 7, 3, E[3]).r(CX + x + 8, y - 16, 3, 8, E[2]).r(CX + x + 4, y - 10, 6, 3, E[2]); t.plan = 0; return t;
}
