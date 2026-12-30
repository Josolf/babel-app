// Ce que les tours partagent : les quatre ciels, la mer, et les briques de laiton, de verre et de pierre.
import { G, Toile } from './toile.mjs';
export { G, Toile };
export const L = 768, H = 232, DX = 256, CX = 372, MER = 206;
export const h2 = (a, b) => { let n = (a * 374761393 + b * 668265263) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };
export const mix = (a, b, k) => a + (b - a) * k, borne = (v, a, b) => Math.max(a, Math.min(b, v));
/** Une teinte de la gamme P, de 0 (sombre) à 1 (clair). */
export const ton = (P, v) => P[borne(Math.round(v * (P.length - 1)), 0, P.length - 1)];
/** Lumière sur un cylindre, venue de la gauche, avec un reflet à droite. */
export const lum = (u) => 0.40 + 0.48 * Math.cos(Math.asin(borne(u, -1, 1)) + 0.72) + (u > 0.9 ? 0.12 : 0);
export const metal = (u) => lum(u) + (u > -0.62 && u < -0.46 ? 0.2 : 0) + (u > 0.42 && u < 0.52 ? 0.12 : 0);
export const mod = (a, n) => ((a % n) + n) % n;
export const NUIT = [...'abcdefgh'];
/** Les quatre moments. C : ciel, du zénith à la lumière ; M : mer ; teinte : la lumière reçue par la tour. */
export const MOMENTS = {
  aube: { C: G.cielAube, M: G.merAube, teinte: [1.03, 0.95, 0.98], loin: [1, 2, 0], feux: true },
  jour: { C: G.cielJour, M: G.merJour, teinte: [1.04, 1.03, 1], loin: [1, 2, 0], feux: false },
  soir: { C: G.cielSoir, M: G.merSoir, teinte: [1.03, 0.88, 0.86], loin: [2, 3, 1], feux: true },
  nuit: { C: NUIT, M: G.merNuit, teinte: [0.86, 0.88, 1.05], loin: [2, 3, 1], feux: true },
};
/** Éclaircit le ciel d'un cran dans une zone : rayons, halos. */
export function eclaircir(t, gamme, dedans, x0 = -DX, x1 = L - DX, y0 = 0, y1 = MER, cran = 1) {
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const k = gamme.indexOf(t.lit(x, y)); if (k >= 0 && dedans(x, y)) t.px(x, y, gamme[Math.min(gamme.length - 1, k + cran)]); }
}
export const rayon = (t, gamme, x0, l0, x1, l1, y1 = MER, cran = 1) => eclaircir(t, gamme, (x, y) => { const k = y / y1, c = mix(x0, x1, k), l = mix(l0, l1, k); return x >= c && x < c + l; }, -DX, L - DX, 0, y1, cran);
export function etoiles(t, C, haut = 100) {
  for (let i = 0; i < 74; i++) { const x = Math.round(-250 + 756 * h2(i, 5)), y = Math.round(4 + haut * h2(i, 9) ** 1.4); t.px(x, y, C[i % 4 ? 5 : 7]); if (i % 4 === 0) t.px(x - 1, y, C[4]).px(x + 1, y, C[4]).px(x, y - 1, C[4]).px(x, y + 1, C[4]); }
}
export function lune(t, mx, my, r, gamme = NUIT) {
  eclaircir(t, gamme, (x, y) => { const d = Math.hypot(x - mx, y - my); return d < r * 1.55 && (d < r * 1.46 || (x + y) % 2 === 0); });
  t.disque(mx, my, r, 'o').disque(mx - 1, my - 1, r - 1, 'p').disque(mx - Math.round(r / 6), my - Math.round(r / 5), Math.round(r * 0.72), 'x');
  for (const [x, y, q, e] of [[-0.35, -0.27, 0.2, 0.17], [0.28, -0.48, 0.14, 0.1], [0.14, 0.28, 0.28, 0.2], [-0.55, 0.38, 0.14, 0.1], [0.58, 0.07, 0.1, 0.1], [-0.14, 0.69, 0.14, 0.07]]) { const a = Math.round(mx + x * r), b = Math.round(my + y * r), c = Math.round(q * r), d = Math.round(e * r); t.disque(a, b, c, 'o', d).disque(a + 1, b + 1, Math.max(1, c - 1), 'n', Math.max(1, d - 1)).disque(a + 1, b + 2, Math.max(1, c - 2), 'o', Math.max(1, d - 2)); }
}
/** Le soleil : haut et pâle à midi, bas et large au bord du jour. */
export function soleil(t, x, y, r, C, moment) {
  const [a, b, c] = moment === 'jour' ? ['w', 'x', 'h'] : moment === 'soir' ? ['v', 'w', 'x'] : ['n', 'o', 'p'];
  eclaircir(t, C, (i, j) => { const d = Math.hypot(i - x, j - y); return d < r * 1.9 && (d < r * 1.8 || (i + j) % 2 === 0); }); eclaircir(t, C, (i, j) => Math.hypot(i - x, j - y) < r * 1.35);
  t.disque(x, y, r, a).disque(x, y, r - 2, b).disque(x - 1, y - 1, Math.round(r * 0.66), c);
  if (moment !== 'jour') for (const [j, l] of [[0.25, 0.7], [0.5, 0.9], [0.72, 0.6]]) t.r(Math.round(x - r * l), Math.round(y + r * j), Math.round(r * l * 1.7), j > 0.4 ? 2 : 1, C[5]);
}
/** Les nuages : de gros cumulus le jour, des traînées le soir, presque rien la nuit. */
export function nuages(t, moment, C) {
  const pose = (l, tons) => l.forEach(([x, y, r]) => t.nuage([[x, y, r], [Math.round(x - r * 1.05), y + Math.round(r * 0.35), Math.round(r * 0.7)], [Math.round(x + r * 1.1), y + Math.round(r * 0.25), Math.round(r * 0.75)], [Math.round(x + r * 2), y + Math.round(r * 0.55), Math.round(r * 0.45)], [Math.round(x - r * 1.8), y + Math.round(r * 0.6), Math.round(r * 0.4)]], tons.map((k) => C[k])));
  if (moment === 'jour') { pose([[-210, 40, 15], [-60, 26, 18], [96, 44, 14], [232, 22, 17], [500, 40, 18]], [3, 2, 1, 1]); pose([[-140, 78, 13], [20, 84, 16], [170, 92, 14], [286, 66, 15], [470, 92, 17]], [5, 4, 3, 2]); pose([[-226, 128, 12], [-76, 136, 14], [96, 140, 12], [226, 134, 13], [500, 142, 12]], [7, 5, 4, 3]); }
  if (moment === 'aube') { pose([[-190, 46, 12], [30, 38, 14], [250, 48, 13], [492, 34, 15]], [3, 2, 1, 1]); pose([[-100, 96, 12], [140, 92, 13], [484, 98, 14]], [5, 4, 3, 2]); pose([[-220, 138, 10], [20, 146, 11], [214, 140, 10]], [7, 6, 5, 4]); }
  if (moment === 'soir') for (const [x, y, l] of [[-240, 118, 90], [-130, 134, 70], [-60, 104, 110], [60, 128, 84], [150, 146, 60], [200, 110, 70], [440, 124, 70], [470, 150, 50], [-220, 158, 60], [-20, 160, 80], [110, 172, 60]]) { const c = C[y < 126 ? 4 : 6]; t.r(x, y, l, 2, c).r(x + 8, y - 1, l - 24, 1, c).r(x + 14, y + 2, l - 20, 1, c); }
  if (moment === 'nuit') { const o = C !== NUIT; pose(o ? [[-200, 30, 16], [-70, 20, 20], [70, 34, 16], [210, 18, 18], [480, 26, 20]] : [[-190, 70, 9], [92, 96, 9], [486, 88, 10]], o ? [3, 2, 1, 1] : [4, 3, 3, 2]); if (o) { pose([[-140, 78, 14], [10, 88, 16], [160, 80, 13], [496, 92, 16]], [4, 3, 2, 2]); pose([[-220, 130, 14], [-60, 138, 15], [110, 134, 14], [240, 140, 12]], [5, 4, 3, 3]); } }
}
export const bandes = (t, moment, C) => t.degrade(-DX, 0, L, moment === 'soir' || moment === 'aube' ? [[C[0], 34], [C[1], 48], [C[2], 44], [C[3], 36], [C[4], 26], [C[5], 30]] : moment === 'jour' ? [[C[0], 26], [C[1], 46], [C[2], 56], [C[3], 46], [C[4], 40]] : [[C[0], 34], [C[1], 50], [C[2], 50], [C[3], 44], [C[4], 40]]);
/** L'astre du moment ; astre : { jour, nuit, soir, aube }, chacun [x, y, rayon], ou null pour ne rien montrer. */
export const ASTRES = { jour: [176, 40, 17], nuit: [214, 56, 26], soir: [196, 184, 24], aube: [176, 188, 20] };
export function astre(t, moment, C, ou = {}) { const a = { ...ASTRES, ...ou }[moment]; if (a) (moment === 'nuit' ? lune(t, ...a, C) : soleil(t, ...a, C, moment)); return a; }
/** Ciel, îles et mer. Rend le moment, avec la gamme de ciel employée. */
export function decor(t, moment, { astres, orage, rayons, reflets = [], sol = 'mer' } = {}) {
  const m = { ...MOMENTS[moment], nom: moment }; if (orage && moment === 'nuit') m.C = G.cielOrage; const { C } = m;
  bandes(t, moment, C); if (moment === 'soir' || (moment === 'nuit' && !orage)) etoiles(t, C, moment === 'soir' ? 60 : 100);
  const a = astre(t, moment, C, orage ? { nuit: null, ...astres } : astres); nuages(t, moment, C);
  if (rayons && (moment === 'jour' || moment === 'aube')) for (const [x, l] of [[-190, 20], [-150, 44], [-30, 12], [40, 34], [150, 16], [210, 40], [440, 14], [476, 34]]) rayon(t, C, x, l, x + 96, l * 1.5);
  iles(t, ...m.loin.map((k) => C[k])); if (sol !== 'mer') { SOLS[sol](t, m); return m; } mer(t, m.M, [...reflets, ...(a ? [[a[0], a[2] * 0.75, moment === 'soir' ? 'v' : 'o', 'x']] : [])]); return m;
}
/** Montagnes et îles au loin. */
export function iles(t, c1, c2, c3) {
  const mont = (pts, c, cl) => { for (let k = 0; k < pts.length - 1; k++) { const [x0, y0] = pts[k], [x1, y1] = pts[k + 1]; for (let x = x0; x <= x1; x++) { const y = Math.round(y0 + (y1 - y0) * (x - x0) / (x1 - x0)); t.r(x, y, 1, Math.max(0, MER - y), c); if (y1 < y0) t.r(x, y, 1, 3 + (mod(x * 7, 5) > 2 ? 2 : 0), cl); } } };
  mont([[-256, 176], [-238, 170], [-214, 184], [-196, 178], [-150, 206]], c1, c2); mont([[-120, 206], [-92, 190], [-80, 194], [-60, 182], [-38, 196], [-20, 193], [10, 206]], c1, c2); mont([[70, 206], [98, 192], [112, 197], [128, 188], [160, 206]], c1, c2); mont([[430, 206], [462, 182], [476, 188], [498, 170], [511, 176]], c1, c2);
  mont([[-256, 192], [-230, 188], [-206, 206]], c3, c1); mont([[470, 206], [492, 192], [511, 196]], c3, c1);
}
/** La mer : lignes de houle, plus serrées vers l'horizon, et reflets. */
export function mer(t, P, reflets = [], y0 = MER) {
  for (let y = y0; y < H; y++) { const k = (y - y0) / (H - y0); t.r(-DX, y, L, 1, P[k < 0.12 ? 3 : k < 0.45 ? 2 : 1]); }
  t.r(-DX, y0, L, 1, P[4]);
  for (let y = y0 + 2; y < H; y += y < y0 + 8 ? 2 : 3) for (let i = 0; i < 60; i++) { const a = h2(i, y), x = Math.round(-DX + L * h2(i, y + 91)), l = Math.round(3 + (y - y0) * 0.55 * a + 4 * a); if (a > 0.35) t.r(x, y, l, 1, P[a > 0.86 ? 5 : a > 0.6 ? 4 : 3]); else t.r(x, y, l + 4, 1, P[0]); }
  for (const [cx, l, c1, c2] of reflets) for (let y = y0 + 1; y < H; y++) { const e = l * (0.5 + 0.6 * (y - y0) / (H - y0)); for (let i = 0; i < 4; i++) { const a = h2(i + cx, y * 3); if (a > 0.38) t.r(Math.round(cx - e + 2 * e * h2(i, y + cx)), y, 2 + Math.round(5 * a), 1, a > 0.75 ? c2 : c1); } }
}
/** Écume au pied d'un mur. */
export const ecume = (t, x0, x1, y, P) => { for (let x = x0; x < x1; x++) { const a = h2(x >> 2, y); t.px(x, y + (a > 0.6 ? 1 : 0), P[6]); if (a > 0.3) t.px(x, y + 1 + (a > 0.6 ? 1 : 0), P[5]); } };
/** Une des six salles, derrière une baie : arc brisé, plein cintre, anse. cadre : teintes du bord vers l'extérieur, [côté clair, côté sombre]. */
export function salle(t, x, y, w, h, piece, forme, cadre) {
  const p = new Toile(w, h); piece(p, w, h); const m = w / 2, avant = t.plan;
  const demi = (j) => { if (j < 0 || j >= h) return 0; if (forme === 'ogive') { const a = 13; return j >= a ? m : m * (1 - (1 - (j + 0.6) / a) ** 2.1); } if (forme === 'hublot') { const a = 9, k = j < a ? a - j - 0.5 : j >= h - a ? j - h + a + 0.5 : 0; return m - a + Math.sqrt(a * a - k * k); } const a = 13; return j >= a ? m : m * Math.sqrt(1 - ((a - j - 0.5) / a) ** 2 * 0.8); };
  const dedans = (i, j) => j >= 0 && j < h && Math.abs(i + 0.5 - m) < demi(j), e = cadre.length;
  for (let j = -e; j < h + e; j++) for (let i = -e; i < w + e; i++) {
    if (dedans(i, j)) { t.plan = 2; t.px(x + i, y + j, p.lit(i, j) ?? '0'); if (!dedans(i, j - 2) || !dedans(i - 1, j)) t.px(x + i, y + j, '0'); t.plan = avant; continue; }
    let d = 99; for (let b = -e; b <= e; b++) for (let a = -e; a <= e; a++) { const q = Math.hypot(a, b); if (q < d && q <= e + 0.3 && dedans(i + a, j + b)) d = q; }
    if (d < 99) { const c = cadre[Math.min(e, Math.max(1, Math.round(d))) - 1]; t.px(x + i, y + j, i < m && j < h ? c[0] : c[1]); }
  }
}
/** Un tambour : pour chaque point, motif(u, s, j) ; s est la distance le long du mur. bombe : creux vers le bas (+) ou le haut (-). */
export function tambour(t, cx, y0, y1, R, bombe, motif, R1 = R) {
  for (let j = 0; j < y1 - y0; j++) { const r = mix(R, R1, j / (y1 - y0)); for (let x = -Math.floor(r); x <= r; x++) { const u = x / (r + 0.5), c = motif(u, Math.asin(u) * r, j, y1 - y0); if (c) { const y = y0 + j + Math.round(bombe * Math.sqrt(1 - u * u)); t.px(cx + x, y, c); if (R1 !== R && j) t.px(cx + x, y + 1, c); } } }
}
/** Tuyau d'orgue : corps de métal, bouche en ogive, calotte. */
export function tuyau(t, x, y0, y1, l, P = G.argent, B = G.or, bouche = true) {
  for (let i = 0; i < l; i++) { const u = (i + 0.5) / l * 2 - 1, v = borne(metal(u), 0, 1); t.r(x + i, y0 + (Math.abs(u) > 0.75 && l > 3 ? 1 : 0), 1, y1 - y0, ton(P, v)); }
  t.r(x + 1, y0, Math.max(1, l - 2), 1, P[P.length - 1]).r(x, y0 + 3, l, 1, B[5]).r(x, y0 + 4, l, 1, B[2]);
  if (bouche && l > 3) { const b = y1 - Math.round(l * 1.7) - 4; for (let j = 0; j < l; j++) { const w = Math.round((l - 2) * Math.min(1, (j + 1) / l)); t.r(x + Math.round((l - w) / 2), b + j, w, 1, B[j % 3 ? 5 : 6]); } t.r(x + 1, b + l, l - 2, 2, '0').r(x + 1, b + l + 2, l - 2, 1, B[6]); }
}
/** Éclat à quatre branches. */
export const eclat = (t, x, y, r, c = G.verre[5], d = G.verre[4]) => { for (let i = 1; i <= r; i++) t.px(x + i, y, d).px(x - i, y, d).px(x, y + i, d).px(x, y - i, d); t.px(x, y, c); if (r > 1) t.px(x + 1, y, c).px(x - 1, y, c).px(x, y + 1, c).px(x, y - 1, c); };
/** Socle de pierre à arcades, posé dans l'eau. */
export function socle(t, cx, y0, y1, R, R1, { P = G.roche, arche = 34, bombe = 7, rail = G.or } = {}) {
  tambour(t, cx, y0, y1, R, bombe, (u, s, j, h) => {
    const m = mod(s + arche / 2, arche) - arche / 2, d = Math.hypot(m / (arche * 0.40), (h - 2 - j) / (h * 0.66)), v = lum(u) * 0.8, n = h2(Math.floor((s + (Math.floor(j / 5) % 2) * 6) / 12), Math.floor(j / 5) + 7);
    if (d < 1) return ton(P, v - 0.34 - (d > 0.86 ? 0.1 : 0)); if (d < 1.16) return ton(P, v + 0.16); if (Math.abs(Math.abs(m) - arche / 2) < 2.2) return ton(P, v + (m > 0 ? 0.16 : -0.06));
    return ton(P, v + (j % 5 === 4 ? -0.12 : n > 0.85 ? 0.08 : n < 0.15 ? -0.08 : 0));
  }, R1);
  if (rail) tambour(t, cx, y0 - 3, y0 + 2, R + 2, bombe, (u, s, j) => ton(rail, borne(metal(u) + [0.3, 0.12, -0.1, -0.28, -0.5][j], 0, 1)));
}

/** Le dessus d'un tambour ou d'un pont, vu en biais. */
export const dessus = (t, cx, y, R, b, P, v = 0.25) => { for (let x = -R; x <= R; x++) { const e = Math.round(b * Math.sqrt(1 - (x / (R + 0.5)) ** 2)); for (let j = -e; j <= e; j++) t.px(cx + x, y + j, ton(P, v + (j < -e + 2 ? -0.12 : 0) + (x < -R * 0.3 ? 0.12 : 0))); } };

/** Collines superposées, de la plus lointaine à la plus proche. */
export function collines(t, P, couches, grain = 0.12) {
  t.plan = 1; for (const [y0, a, l, ph, v] of couches) for (let x = -DX; x < L - DX; x++) { const y = Math.round(y0 - a * Math.sin(x / l + ph) - a * 0.4 * Math.sin(x / (l * 0.37) + ph * 2)); for (let j = y; j < H; j++) { const n = h2(x >> 1, j); t.px(x, j, ton(P, v + (j === y ? 0.22 : j < y + 3 ? 0.1 : 0) - (j - y) * 0.004 + (n > 0.94 ? grain : n < 0.05 ? -grain : 0))); } } t.plan = 0;
}
const SOLS = {
  prairie: (t) => collines(t, G.herbe, [[196, 7, 46, 1, 0.3], [206, 6, 62, 3, 0.45], [218, 4, 40, 0, 0.6]]),
  dunes: (t) => collines(t, G.sable, [[194, 8, 52, 2, 0.42], [206, 6, 70, 0.5, 0.56], [219, 4, 44, 4, 0.68]], 0.08),
  nuages(t, m) { const c = (...l) => l.map((k) => m.C[k]); t.r(-DX, 200, L, 32, m.C[3]); mousse(t, [[-250, 218, 28], [-200, 222, 31], [-150, 216, 27], [-100, 222, 32], [-48, 217, 28], [2, 222, 31], [52, 216, 27], [104, 222, 32], [156, 217, 28], [206, 222, 31], [256, 218, 27], [306, 223, 30], [356, 219, 28], [406, 223, 30], [456, 217, 28], [506, 214, 28]], 5, m.feux ? c(5, 4, 4, 3) : c(6, 5, 4, 3)); },
  ville(t, m) {
    const { C } = m, B = G.beton; for (const [n, g, y, c, d] of [[34, 1, 128, m.loin[1], m.loin[0]], [26, 7, 150, m.loin[0], m.loin[2]]]) for (let i = 0; i < n; i++) { const l = 16 + Math.round(16 * h2(i, g)), x = -DX + Math.round(i * L / n), h = Math.round(y + 56 * h2(i, g + 1)); t.r(x, h, l + 8, H - h, C[c]).r(x, h, 1, H - h, C[d]); if (h2(i, g + 2) > 0.6) t.r(x + (l >> 1), h - 10, 1, 10, C[c]); for (let yy = h + 5; yy < 206; yy += 6) for (let xx = x + 4; xx < x + l + 4; xx += 5) if (h2(xx, yy) > 0.55) t.r(xx, yy, 2, 3, m.feux ? (h2(xx, yy + 1) > 0.75 ? G.neonB[3] : h2(xx, yy + 1) < 0.2 ? G.neonA[3] : 'w') : C[d]); }
    for (let y = 204; y < H; y++) t.r(-DX, y, L, 1, B[y < 206 ? 4 : y < 214 ? 2 : 1]); for (let i = 0; i < 150; i++) { const x = Math.round(-DX + L * h2(i, 71)), y = 208 + Math.round(22 * h2(i, 73)); t.r(x, y, 3 + Math.round(9 * h2(i, 75)), 1, m.feux ? [G.neonA[2], G.neonB[2], B[4], B[3]][i % 4] : B[i % 2 ? 4 : 3]); }
  },
};
/** Un banc de nuages : de petites bosses posées sur de grandes. */
export const mousse = (t, gros, g, tons) => t.nuage(gros.flatMap(([x, y, r], k) => [[x, y, r], [Math.round(x - r * 0.62), Math.round(y - r * (0.45 + 0.2 * h2(k, g))), Math.round(r * (0.34 + 0.16 * h2(k, g + 1)))], [Math.round(x + r * 0.2), Math.round(y - r * 0.82), Math.round(r * (0.36 + 0.14 * h2(k, g + 2)))], [Math.round(x + r * 0.88), Math.round(y - r * 0.4), Math.round(r * (0.3 + 0.2 * h2(k, g + 3)))]]), tons);
/** Touffes d'herbe et fleurs, au premier plan. */
export function touffes(t, x0, x1, y, P = G.herbe, fleurs = ['Ձ', 'w', 'h', 'C']) { for (let x = x0; x < x1; x += 2) { const n = h2(x, 3), h = 2 + Math.round(4 * h2(x, 5)); if (n > 0.45) for (let j = 0; j < h; j++) t.px(x + (j > 2 ? (n > 0.7 ? 1 : -1) : 0), y - j + Math.round(3 * h2(x, 9)), P[j > h - 2 ? 5 : 3]); if (n > 0.93) t.r(x, y - h - 1, 2, 2, fleurs[Math.floor(h2(x, 11) * fleurs.length)]); } }
/** Lanterne suspendue. */
export const lampion = (t, x, y, c = 'v') => { t.r(x, y - 3, 1, 3, '0').r(x - 1, y, 3, 1, '0'); t.plan = 2; t.r(x - 2, y + 1, 5, 4, c).r(x - 1, y + 2, 3, 2, 'x'); t.plan = 1; t.r(x - 1, y + 5, 3, 1, '0'); };
