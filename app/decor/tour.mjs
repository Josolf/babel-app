// Le décor de l'accueil : la tour de Babel, vue en coupe. Chaque pièce est une catégorie de l'app.
import { livres } from './meubles.mjs';
import { PIECES } from './pieces.mjs';
import { MOMENTS, astre, bandes, eclaircir, etoiles, nuages } from './scene.mjs';
import { Toile } from './toile.mjs';
const L = 512, G = 256, H = 232, CX = 372; // G : ciel ajouté à gauche, là où l'accueil écrit son titre
let M = MOMENTS.nuit;
/** Les habillages de la tour. P : pierre, du sombre au clair ; frise : fond, ombre, motif ; toit : clair, moyen, sombre, ombre. */
export const STYLES = {
  ivoire: { P: [...'αβγδεζηθ'], frise: 'JIw', toit: 'KJIb', orne: 'wu', creneaux: true, couronne: 'dome', bannieres: ['BA', 'JI', 'JI', 'BA'] },
  ardoise: { P: [...'абвгдежз'], frise: 'FEw', toit: 'HGFE', orne: 'wu', creneaux: false, couronne: 'chantier', bannieres: ['BA', 'BA', 'LA', 'LA'] },
  cerisier: { P: [...'ⲀⲂⲄⲆⲈⲊⲌⲎ'], frise: 'LAx', toit: 'MLAi', orne: 'wu', creneaux: false, couronne: 'cerisier', bannieres: ['LA', 'JI', 'JI', 'LA'], feuille: 'ՁՂՃL', fleurs: 'hՁ' },
  braise: { P: [...'ⰀⰁⰂⰃⰄⰅⰆⰇ'], frise: 'BAw', toit: 'vCBA', orne: 'wv', creneaux: true, couronne: 'brasier', bannieres: ['BA', 'BA', 'CB', 'CB'], feuille: 'DCBA', fleurs: 'wv', eau: 'xwv' },
  basalte: { P: [...'ικλμνξοπ'], frise: 'κιτ', toit: 'τσρE', orne: 'στ', creneaux: false, couronne: 'cristal', bannieres: ['LA', 'LA', 'JI', 'JI'] },
};
const FEUILLE = 'HGFE', feuille = () => ST.feuille ?? FEUILLE;
let ST = STYLES.basalte, PIERRE = ST.P;
const h2 = (a, b) => { let n = (a * 374761393 + b * 668265263) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; };

/** Un banc de nuages : de petites bosses inégales posées sur de grandes. */
const banc = (gros, g) => gros.flatMap(([x, y, r], k) => [[x, y, r], [Math.round(x - r * 0.62), Math.round(y - r * (0.45 + 0.2 * h2(k, g))), Math.round(r * (0.34 + 0.16 * h2(k, g + 1)))], [Math.round(x + r * 0.2), Math.round(y - r * 0.82), Math.round(r * (0.36 + 0.14 * h2(k, g + 2)))], [Math.round(x + r * 0.88), Math.round(y - r * 0.4), Math.round(r * (0.3 + 0.2 * h2(k, g + 3)))]]);
function lointain(t) {
  const { C } = M, [m1, m2, m3] = M.loin, nuit = C[m3], bord = C[Math.max(0, m3 - 1)];
  // autres tours et montagnes, en silhouettes
  const mont = (pts, c, cl) => { for (let k = 0; k < pts.length - 1; k++) { const [x0, y0] = pts[k], [x1, y1] = pts[k + 1]; for (let x = x0; x <= x1; x++) { const y = Math.round(y0 + (y1 - y0) * (x - x0) / (x1 - x0)); t.r(x, y, 1, H - y, c); if (cl && y1 < y0) t.r(x, y, 1, 3 + ((x * 7) % 5 > 2 ? 2 : 0), cl); } } };
  mont([[-256, 160], [-236, 140], [-222, 150], [-190, 118], [-176, 134], [-166, 130], [-134, 166], [-110, 148], [-96, 154], [-66, 130], [-48, 150], [-30, 146], [0, 172], [22, 150], [30, 156], [58, 126], [70, 140], [78, 136], [104, 166], [126, 150], [140, 158], [168, 132], [184, 150], [196, 146], [230, 176], [262, 156], [290, 180], [440, 180], [462, 150], [474, 158], [500, 128], [511, 138]], C[m1], C[m2]);
  mont([[-256, 184], [-214, 160], [-180, 182], [-146, 166], [-104, 188], [-60, 164], [-24, 180], [0, 190], [40, 168], [64, 178], [98, 156], [136, 184], [170, 164], [206, 186], [240, 170], [300, 190], [440, 190], [470, 170], [511, 180]], C[m3], C[m1]);
  const tour = (x, y, w, n) => { for (let k = 0; k < n; k++) { const l = w + k * 6, yy = y + k * 15; t.r(x - (l >> 1), yy, l, 15, nuit).r(x - (l >> 1) - 1, yy, l + 2, 2, bord).r(x - (l >> 1), yy + 2, 2, 13, C[m2]).r(x - (l >> 1) - 1, yy, 3, 1, C[m2 + 1]); for (let i = 5; i < l - 4; i += 6) t.r(x - (l >> 1) + i, yy + 6, 2, 4, (i + k * 5) % 4 || !M.feux ? bord : 'v'); } t.r(x - 1, y - 9, 2, 9, bord).s(x + 1, y - 9, 'BB.\nBBB\nBB.'); };
  tour(112, 128, 16, 5); tour(-150, 142, 12, 4); tour(484, 116, 14, 6);
}

const arc = (R, ry) => (x) => Math.round(ry * Math.sqrt(Math.max(0, 1 - (x / (R + 0.5)) ** 2)));
const borne = (v, m = 7) => PIERRE[Math.max(0, Math.min(m, Math.round(v)))];
/** Lumière de lune, à gauche ; l'ombre tourne avec le mur. */
const jour = (x, R) => 3.1 + 2.1 * Math.cos(Math.asin(Math.max(-1, Math.min(1, x / (R + 1)))) + 0.85);

/** Un étage de la tour : cylindre de pierre vu légèrement de dessus. */
function etage(t, yh, yb, R, ry) {
  const c = arc(R, ry);
  for (let x = -R; x <= R; x++) {
    const an = Math.asin(x / (R + 0.5)), dev = (an + 2) * R;
    for (let j = 0; j <= yb - yh; j++) {
      const q = Math.floor(j / 7), dans = j % 7, dec = dev + (q % 2) * 9, n = Math.floor(dec / 18), pos = dec - n * 18, a = h2(n, q * 31 + R), mi = Math.sin(((n + 0.5) * 18 - (q % 2) * 9) / R - 2);
      let v = jour(mi * R, R) + (a > 0.9 ? 0.6 : a < 0.12 ? -0.6 : 0);
      if (dans === 6) v -= 1; else if (pos < 1.02) v -= 1; else if (dans === 0 && x < R * 0.35) v += 0.6;
      t.px(CX + x, yh + c(x) + j, borne(v, 6));
    }
    if (x < -R + 3) t.r(CX + x, yh + c(x), 1, yb - yh, PIERRE[x === -R ? 5 : x === -R + 1 ? 7 : 6]); if (x === R) t.r(CX + x, yh + c(x), 1, yb - yh, PIERRE[0]);
  }
}
/** Chemin de ronde : dalle, puis corniche avec sa frise émaillée. */
function terrasse(t, y, R, ry) {
  const c = arc(R, ry), [f, o, m] = ST.frise;
  for (let x = -R; x <= R; x++) {
    for (let j = -c(x); j <= c(x); j++) t.px(CX + x, y + j, PIERRE[j < -c(x) + 3 ? 1 : 2]);
    const b = y + c(x), k = jour(x, R), ombre = x > R * 0.62, u = ((Math.round(Math.asin(x / (R + 0.5)) * R) % 9) + 9) % 9;
    t.px(CX + x, b, borne(k + 1.8)).px(CX + x, b + 1, borne(k + 0.6));
    for (let j = 2; j < 7; j++) { const d = Math.abs(u - 4) + Math.abs(j - 4); t.px(CX + x, b + j, d < 2 || (u === 0 && j === 4) ? (ombre ? ST.orne[1] : m) : ombre ? o : f); }
    t.px(CX + x, b + 7, ombre ? ST.orne[1] : ST.orne[0]).px(CX + x, b + 8, PIERRE[0]).px(CX + x, b + 9, borne(k - 2.2));
  }
}
function parapet(t, y, R, ry) {
  const c = arc(R, ry);
  for (let x = -R; x <= R; x++) {
    const b = y + c(x), k = jour(x, R);
    if (ST.creneaux) { // merlons à degrés, comme à Babylone
      const m = (x + R + 1) % 12, h = [3, 5, 5, 8, 8, 5, 5, 3, 3, 3, 3, 3][m];
      for (let j = h + 1; j < h + 3; j++) if (PIERRE.indexOf(t.lit(CX + x, b - j)) > 3) t.px(CX + x, b - j, PIERRE[j === h + 1 ? 2 : 3]); // ombre derrière, pour détacher les merlons du mur
      t.r(CX + x, b - h, 1, h, borne(m === 6 ? k - 0.8 : k + 0.5)); t.px(CX + x, b - h, h === 8 ? ST.orne[0] : borne(k + 1.7)); if (m === 3 || m === 4) t.r(CX + x, b - 5, 1, 2, PIERRE[1]);
    } else {
      const m = (x + 400) % 20; if (m < 4) { t.r(CX + x, b - 8, 1, 8, borne(m === 3 ? k - 1.3 : k + 0.4)); t.px(CX + x, b - 8, borne(k + 1.7)); if (m === 1 || m === 2) t.px(CX + x, b - 9, ST.orne[0]); }
      else { if (m % 4 === 1) t.r(CX + x, b - 5, 1, 5, borne(k)); t.px(CX + x, b - 6, borne(k + 1.4)).px(CX + x, b - 5, borne(k - 0.6)).px(CX + x, b - 1, borne(k - 0.4)); }
    }
  }
}

/** Baie voûtée : la lueur sur le mur, l'arc, puis la pièce dessinée à part. */
function baie(t, x, y, w, h, piece) {
  const p = new Toile(w, h); piece(p, w, h); const P = PIERRE, mx = x + w / 2;
  const demi = (j) => { const a = 13; return j >= a ? w / 2 : Math.round((w / 2) * Math.sqrt(1 - ((a - j - 0.5) / a) ** 2 * 0.8)); };
  for (let j = -9; j < h + 12; j++) for (let i = -w / 2 - 9; i < w / 2 + 9; i++) { const dx = Math.max(0, Math.abs(i + 0.5) - w / 2), dy = j < 0 ? -j : Math.max(0, j - h), d = Math.hypot(dx, dy), n = P.indexOf(t.lit(mx + i, y + j)); if (n > 0 && n < 7 && (d < 6 || (d < 9 && (i + j) % 2 === 0))) t.px(mx + i, y + j, P[n + 1]); }
  for (let j = -5; j < h; j++) { const e = j < 0 ? demi(0) + [-7, -3, 0, 2, 3][j + 5] : demi(j) + 5; for (let i = -Math.round(e); i < Math.round(e); i++) {
    if (j >= 0 && Math.abs(i + 0.5) < demi(j)) continue;
    const g = i < 0, bord = i === -Math.round(e) || j === -5 || (j < 8 && Math.abs(i + 0.5) > e - 1.2), dedans = j < 0 ? j === -1 && Math.abs(i) < demi(0) : Math.abs(i + 0.5) < demi(j) + 1, joint = j < 10 ? Math.abs(i) % 8 === 4 : j % 7 === 6;
    t.px(mx + i, y + j, dedans ? ST.orne[g ? 0 : 1] : bord ? P[g ? 7 : 4] : joint ? P[g ? 4 : 3] : P[g ? 6 : 5]);
  } }
  t.r(mx - 4, y - 7, 8, 8, P[6]).r(mx - 4, y - 7, 8, 1, P[7]).r(mx + 3, y - 6, 1, 7, P[3]).r(mx - 4, y + 1, 8, 1, P[1]).r(mx - 1, y - 5, 2, 4, ST.orne[0]).r(mx - 2, y - 4, 4, 2, ST.orne[0]);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (Math.abs(i - w / 2 + 0.5) < demi(j)) { t.plan = 2; t.px(x + i, y + j, p.lit(i, j) ?? '0'); if (Math.abs(i - w / 2 + 0.5) >= demi(j) - 2 && i < w / 2) t.px(x + i, y + j, P[j < 6 ? 0 : 1]); if (j < 2 || (j < 3 && Math.abs(i - w / 2) > w / 4)) t.px(x + i, y + j, P[0]); }
  t.plan = 1; t.r(x - 6, y + h, w + 12, 3, P[5]).r(x - 6, y + h, w + 12, 1, P[7]).r(x - 6, y + h + 2, w + 12, 1, P[3]).r(x - 5, y + h + 3, w + 10, 1, P[1]);
}
/** Colonne engagée entre deux baies, avec sa lanterne. */
function colonne(t, y0, y1) {
  const P = PIERRE; [7, 6, 6, 5, 4, 3].forEach((n, i) => t.r(CX - 3 + i, y0, 1, y1 - y0, P[n])); for (let y = y0 + 9; y < y1 - 5; y += 9) t.r(CX - 3, y, 6, 1, P[3]);
  t.r(CX - 5, y0, 10, 2, P[6]).r(CX - 4, y0 + 2, 8, 2, ST.orne[0]).r(CX + 1, y0 + 2, 3, 2, ST.orne[1]).r(CX - 4, y0 + 4, 8, 1, P[1]).r(CX - 4, y1 - 4, 8, 4, P[5]).r(CX - 4, y1 - 4, 8, 1, P[7]).r(CX + 2, y1 - 3, 2, 3, P[3]); lanterne(t, CX - 3, y0 + 12);
}
/** Échauguette accrochée au flanc, sous un toit pointu. */
function tourelle(t, x, y, h, r, toit, drapeau) {
  const P = PIERRE, [a, b, c, d] = ST.toit, ton = (i) => borne(3.1 + 2.3 * Math.cos(Math.asin(Math.max(-1, Math.min(1, i / (r + 0.5)))) + 0.8));
  for (let j = 0; j < r + 5; j++) { const l = Math.round(r * (1 - j / (r + 5))); for (let i = -l; i <= l; i++) t.px(x + i, y + h + j, j % 4 === 0 ? P[1] : borne(P.indexOf(ton(i)) - 1)); }
  for (let i = -r; i <= r; i++) for (let j = 0; j < h; j++) t.px(x + i, y + j, i === -r ? P[7] : i === r ? P[0] : j % 6 === 5 || ((i + r + (Math.floor(j / 6) % 2) * 4) % 8 === 0) ? borne(P.indexOf(ton(i)) - 1) : ton(i));
  t.r(x - r - 1, y + h - 1, 2 * r + 3, 2, ST.orne[1]).r(x - r - 1, y + h - 1, r + 1, 1, ST.orne[0]);
  for (const i of r > 7 ? [-4, 3] : [-1]) t.r(x + i - 1, y + 5, 4, 9, P[1]).r(x + i, y + 5, 2, 8, 'v').r(x + i, y + 7, 1, 6, 'x').r(x + i, y + 4, 2, 1, P[1]);
  for (let j = 0; j <= toit; j++) { const l = Math.round((r + 3) * (j / toit) ** 1.25); for (let i = -l; i <= l; i++) { const q = i / (l + 0.5); t.px(x + i, y - toit + j, (j + Math.abs(i % 3 === 0 ? 1 : 0)) % 4 === 3 ? (q < 0 ? c : d) : q < -0.45 ? a : q < 0.25 ? b : q < 0.7 ? c : d); } }
  t.r(x - r - 3, y + 1, 2 * r + 7, 1, P[0]).r(x, y - toit - 5, 1, 6, 'u').px(x, y - toit - 6, 'x'); if (drapeau) t.s(x + 1, y - toit - 5, `${drapeau}${drapeau}..\n${drapeau}${drapeau}${drapeau}.\n${drapeau}${drapeau}..`);
}
/** Jardins suspendus : des massifs qui débordent du parapet. */
function massif(t, x, y, l, g) {
  const [H1, G1, F1] = feuille(), fl = ST.fleurs ?? 'MD';
  for (let i = 0; i < l; i++) { const h = 3 + Math.round(3.5 * h2(i >> 2, g) + Math.sin(i * 1.1)), b = 2 + Math.round(9 * h2(i >> 1, g + 7)); for (let j = -h; j < b; j++) { const n = h2(i + g, j); if (j > 3 && i % 3 === 2) continue; t.px(x + i, y + j, j === -h ? H1 : j < 0 ? (n > 0.6 ? H1 : G1) : n > 0.72 ? G1 : F1); } if (h2(i, g + 3) > 0.72) t.px(x + i, y - h + 1, fl[0]).px(x + i, y - h, fl[1]); }
}
function cascade(t, x, y0, y1) { const [e1, e2, e3] = ST.eau ?? 'hgK'; t.r(x - 2, y0 - 2, 9, 3, PIERRE[5]).r(x - 2, y0 - 2, 9, 1, PIERRE[7]).r(x - 1, y0, 7, 1, PIERRE[0]); for (let y = y0; y < y1; y++) for (let i = 0; i < 5; i++) t.px(x + i, y, i === 0 ? e1 : h2(i, (y + i * 5) >> 2) > 0.62 ? e1 : h2(i + 9, y >> 3) > 0.5 ? e3 : e2); }

const lanterne = (t, x, y) => t.r(x + 2, y - 3, 1, 3, 'i').s(x, y, '.iii.\niwxwi\nivwvi\niwwwi\n.iii.');
const liane = (t, x, y, n, g) => { const [H1, G1, F1] = feuille(); for (let j = 0; j < n; j++) { const d = Math.round(Math.sin((j + g) / 2.500)); t.px(x + d, y + j, F1); if (j % 3 !== 2) t.px(x + d + (j % 2 ? 1 : -1), y + j, j % 4 ? G1 : H1); if (j % 3 === 0) t.px(x + d + (j % 2 ? -1 : 1), y + j, F1); } };
const arbre = (t, x, y) => { t.r(x - 1, y - 9, 3, 9, 's').r(x - 1, y - 9, 1, 9, 't').px(x - 2, y - 1, 's').px(x + 2, y - 1, 's'); t.nuage([[x - 5, y - 11, 5], [x + 5, y - 12, 5], [x, y - 16, 7]], [...feuille()]); };
const banniere = (t, x, y, c, f, h) => { t.r(x, y, 7, h, c).r(x + 5, y, 2, h, f).r(x - 1, y - 1, 9, 1, 'u').r(x + 2, y + 5, 3, 3, 'w').px(x + 3, y + 4, 'w').px(x + 3, y + 8, 'w'); t.px(x, y + h, c).px(x + 1, y + h, c).px(x + 5, y + h, f).px(x + 6, y + h, f); };

const grue = (t, gx, y, g = 46, d = 22) => { t.r(gx, y, 3, 34, 't').r(gx, y, 1, 34, 'u').r(gx + 2, y, 1, 34, 's'); t.ligne(gx + 1, y - 1, gx - g + 2, y + 5, 'O').ligne(gx + 1, y - 1, gx + d - 2, y + 5, 'O'); t.r(gx - g, y + 6, g + d, 2, 'u').r(gx - g, y + 7, g + d, 1, 's'); for (let i = 0; i < 4; i++) t.ligne(gx - 2 - i * 2, y + 7, gx, y + 9 + i * 2, 's'); t.r(gx + d - 8, y + 8, 1, 2, 'N').b(gx + d - 12, y + 10, 10, 8, 'O', 'P', 'N'); };
/** Rangée de fenêtres éclairées sur un petit cylindre. */
const fenetres = (t, y, h, xs) => { for (const x of xs) t.r(CX + x - 1, y, 6, h, PIERRE[1]).r(CX + x, y - 1, 4, 1, PIERRE[1]).r(CX + x, y + 2, 4, h - 2, 'v').r(CX + x + 1, y + 3, 2, h - 3, 'w').r(CX + x + 1, y + 5, 1, h - 5, 'x').r(CX + x - 2, y, 1, h, PIERRE[7]).r(CX + x, y - 2, 4, 1, PIERRE[7]); };
function couronne(t) {
  const P = PIERRE;
  if (ST.couronne === 'chantier') return chantier(t);
  if (ST.couronne === 'dome') {
    grue(t, CX + 33, 5, 20, 26); etage(t, 25, 40, 34, 3); fenetres(t, 30, 13, [-26, -13, 0, 13, 23].map((x) => x - 1)); terrasse(t, 21, 36, 3);
    // coupole dorée à côtes
    for (let j = -17; j <= 0; j++) { const l = Math.round(24 * Math.sqrt(Math.max(0, 1 - (j / 17.5) ** 2))); for (let i = -l; i <= l; i++) { const q = i / (l + 0.5), cote = [-0.8, -0.42, 0.02, 0.45, 0.82].some((k) => Math.abs(q - k) * l < 0.55); t.px(CX + i, 21 + j, cote ? (q < 0.3 ? 'u' : 's') : q < -0.6 ? 'w' : q < -0.15 ? 'x' : q < 0.35 ? 'w' : q < 0.75 ? 'u' : 't'); } }
    t.r(CX - 25, 20, 51, 2, 'u').r(CX - 25, 20, 26, 1, 'x').r(CX - 25, 22, 51, 1, P[0]).r(CX - 1, 0, 3, 5, 'u').r(CX - 1, 0, 1, 5, 'x');
    return;
  }
  const halo = (cy, r, tons) => { if (M !== MOMENTS.nuit) return eclaircir(t, M.C, (x, y) => { const d = Math.hypot(x - CX, (y - cy) * 1.1); return d < r || (d < r * 1.5 && (x + y) % 2 === 0); }, CX - r * 2, CX + r * 2, 0, 40); for (let y = 0; y < 40; y++) for (let x = -r * 2; x <= r * 2; x++) { const d = Math.hypot(x, (y - cy) * 1.1), k = t.lit(CX + x, y); if ((d < r || (d < r * 1.5 && (x + y) % 2 === 0)) && 'abcd'.includes(k)) t.px(CX + x, y, d < r * 0.7 ? tons[0] : tons[1]); } };
  if (ST.couronne === 'cerisier') {
    // un vieux cerisier a pris racine au sommet
    etage(t, 29, 40, 36, 3); fenetres(t, 33, 9, [-26, 21]); terrasse(t, 26, 38, 3);
    for (const [x0, y0, x1, y1, l] of [[-2, 27, -3, 16, 5], [-3, 18, -15, 9, 3], [-1, 17, 13, 7, 3], [-1, 18, 0, 6, 3], [-6, 27, -2, 22, 3], [5, 27, 1, 22, 3]]) for (let i = 0; i < l; i++) t.ligne(CX + x0 + i, y0, CX + x1 + i, y1, i === 0 ? 't' : i === l - 1 ? 'r' : 's');
    t.nuage([[CX - 27, 13, 7], [CX - 17, 8, 9], [CX + 16, 9, 9], [CX + 27, 14, 7], [CX - 5, 7, 8], [CX + 6, 6, 8], [CX - 12, 14, 6], [CX + 12, 15, 5]], [...'ՁՂՃL']);
    for (let i = 0; i < 26; i++) { const x = Math.round(-30 + 60 * h2(i, 3)), y = Math.round(3 + 14 * h2(i, 8)); if ('ՁՂ'.includes(t.lit(CX + x, y))) t.px(CX + x, y, 'h').px(CX + x + 1, y, 'Ձ'); }
    return;
  }
  if (ST.couronne === 'brasier') {
    halo(12, 24, 'jb'); etage(t, 31, 40, 34, 3); terrasse(t, 28, 36, 3);
    // la vasque, puis le feu
    for (let j = 0; j < 8; j++) { const l = 21 - Math.round(j * j * 0.24); for (let i = -l; i <= l; i++) t.px(CX + i, 21 + j, j === 0 ? (i < 6 ? 'x' : 'w') : j === 1 ? 'u' : i < -l * 0.5 ? 'u' : i < l * 0.4 ? 't' : 's'); }
    const flamme = (x, l, h, c) => { for (let j = 0; j < h; j++) { const k = 1 - j / h, w = l * Math.sqrt(k) * (0.75 + 0.25 * Math.sin(j * 0.7 + x)), d = Math.sin(j * 0.32 + x) * (j / h) * 4; for (let i = -Math.round(w); i <= Math.round(w); i++) t.px(CX + x + d + i, 20 - j, c); } };
    flamme(-11, 6, 12, 'B'); flamme(11, 6, 13, 'B'); flamme(0, 12, 20, 'C'); flamme(-9, 4, 9, 'v'); flamme(9, 4, 9, 'v'); flamme(0, 9, 15, 'v'); flamme(1, 6, 11, 'w'); flamme(0, 3, 6, 'x');
    for (const [x, y] of [[-17, 5], [14, 3], [20, 9], [-22, 12], [-9, 1], [26, 4]]) t.px(CX + x, y, 'v');
    return;
  }
  // un cristal qui flotte au-dessus d'un anneau de pierres levées
  etage(t, 30, 40, 38, 4); terrasse(t, 27, 40, 4);
  halo(13, 20, 'ρE');
  for (const [x, h] of [[-34, 15], [-24, 11], [20, 10], [29, 16]]) { t.r(CX + x, 28 - h, 6, h + 2, P[4]).r(CX + x, 28 - h, 2, h + 2, P[6]).r(CX + x + 5, 28 - h, 1, h + 2, P[1]).r(CX + x, 28 - h, 6, 1, P[7]).r(CX + x + 3, 31 - h, 1, h - 5, 'σ'); }
  t.poly([[CX, 0], [CX + 9, 11], [CX, 27], [CX - 9, 11]], 'σ').poly([[CX, 0], [CX - 9, 11], [CX - 2, 12]], 'τ').poly([[CX - 9, 11], [CX - 2, 12], [CX, 27]], 'σ').poly([[CX + 9, 11], [CX - 2, 12], [CX, 27]], 'ρ').ligne(CX, 1, CX - 2, 12, 'h').ligne(CX - 2, 12, CX, 26, 'τ');
}
function chantier(t) {
  // le sommet n'est pas fini : murs en gradins, échafaudage, grue
  const y = 40, R = 41; const haut = (x) => [15, 15, 9, 9, 13, 4, 4, 0, 0, 6, 6, 12, 8, 8, 14, 14, 17][Math.min(16, Math.floor((x + R) / 5))];
  const s = new Toile(L + G, H, G); etage(s, 14, y, R, 4); for (let x = -R; x <= R; x++) { const c = arc(R, 4)(x), d = haut(x); for (let j = 14 + c + d; j <= y + c; j++) { const k = s.lit(CX + x, j); if (k) t.px(CX + x, j, k); } t.px(CX + x, 14 + c + d, PIERRE[x < 10 ? 7 : 5]); }
  fenetres(t, 30, 12, [-27, -11, 7, 23]);
  // échafaudage à droite
  for (const x of [46, 58]) t.r(CX + x - 8, 8, 2, 38, 't').r(CX + x - 7, 8, 1, 38, 's'); for (const yy of [16, 30]) t.r(CX + 34, yy, 22, 2, 'u').r(CX + 34, yy + 1, 22, 1, 's'); t.ligne(CX + 40, 29, CX + 50, 18, 's').ligne(CX + 40, 44, CX + 50, 32, 's');
  grue(t, CX - 6, 4);
}
function caisse(t, x, y) { t.b(x, y, 15, 12, 't', 'u', 's').r(x + 1, y + 5, 13, 1, 's').r(x + 6, y + 1, 3, 10, 'u').r(x + 6, y + 1, 1, 10, 'w'); }
function ballon(t, x, y) {
  t.nuage([[x, y, 17]], ['D', 'C', 'B', 'A']); for (let j = -17; j <= 17; j++) { const w = Math.sqrt(Math.max(0, 17.300 ** 2 - j * j)); for (const k of [-0.62, 0, 0.62]) for (let i = -2; i <= 2; i++) { const px = Math.round(x + k * w + i * (k ? 0.6 : 1) * w / 17); const c = t.lit(px, y + j); if ('DCBA'.includes(c)) t.px(px, y + j, { D: 'x', C: 'o', B: 'n', A: 'l' }[c]); } }
  t.r(x - 7, y + 16, 15, 2, 'r').r(x - 7, y + 16, 15, 1, 't').ligne(x - 6, y + 18, x - 5, y + 26, 'i').ligne(x + 6, y + 18, x + 5, y + 26, 'i').ligne(x, y + 18, x, y + 21, 'v').px(x, y + 20, 'x'); t.b(x - 6, y + 26, 13, 9, 't', 'u', 's').r(x - 5, y + 29, 11, 1, 's'); livres(t, x - 5, y + 27, 10, 4, 71);
}

export function tour(style, moment = 'nuit') {
  ST = STYLES[style]; PIERRE = ST.P; M = MOMENTS[moment]; const { C } = M, tons = (...l) => l.map((k) => C[k]);
  const t = new Toile(L + G, H, G); bandes(t, moment, C); if (moment === 'soir' || moment === 'nuit') etoiles(t, C, moment === 'soir' ? 60 : 90);
  astre(t, moment, C, { nuit: [268, 52, 29], jour: [262, 44, 19], soir: [216, 160, 26], aube: [206, 166, 22] }); nuages(t, moment, C); lointain(t);
  t.r(-G, 206, L + G, 26, C[3]);
  t.nuage(banc([[-250, 200, 24], [-200, 196, 21], [-148, 202, 26], [-94, 197, 22], [-42, 203, 25], [10, 196, 22], [62, 200, 26], [120, 196, 21], [172, 202, 27], [228, 198, 23], [280, 204, 22], [470, 198, 24], [508, 196, 20]], 5), moment === 'nuit' || moment === 'soir' ? tons(5, 4, 4, 3) : tons(6, 5, 4, 3));
  t.plan = 1;
  // la tour, du bas vers le haut
  const [r1, r2, r3, r4] = ST.bannieres, meurtriere = (x, y) => t.r(CX + x - 1, y - 1, 6, 15, PIERRE[6]).r(CX + x + 4, y, 1, 14, PIERRE[3]).r(CX + x, y, 4, 13, PIERRE[1]).r(CX + x + 1, y + 2, 2, 11, 'v').r(CX + x + 1, y + 4, 1, 9, 'x');
  etage(t, 150, 232, 108, 8); baie(t, CX - 67, 165, 58, 36, PIECES.scripts); baie(t, CX + 9, 165, 58, 36, PIECES.procedures); colonne(t, 162, 204); meurtriere(-95, 170); meurtriere(91, 170);
  terrasse(t, 146, 112, 8); etage(t, 97, 146, 86, 6); baie(t, CX - 60, 110, 52, 33, PIECES['modeles-3d']); baie(t, CX + 8, 110, 52, 33, PIECES.configurations); colonne(t, 107, 146); meurtriere(-77, 115); meurtriere(73, 115);
  banniere(t, CX - 84, 167, r1[0], r1[1], 24); banniere(t, CX + 77, 167, r2[0], r2[1], 24);
  tourelle(t, CX - 107, 127, 36, 10, 26, 'C'); cascade(t, CX + 99, 162, 214);
  arbre(t, CX + 99, 144); massif(t, CX + 84, 146, 9, 3); parapet(t, 146, 112, 8); massif(t, CX - 92, 146, 18, 11); massif(t, CX + 52, 150, 22, 5);
  terrasse(t, 93, 90, 6); etage(t, 44, 92, 67, 5); baie(t, CX - 53, 56, 46, 32, PIECES.logiciels); baie(t, CX + 7, 56, 46, 32, PIECES['mes-outils']); colonne(t, 53, 92);
  banniere(t, CX - 70, 112, r3[0], r3[1], 20); banniere(t, CX + 65, 112, r4[0], r4[1], 20);
  arbre(t, CX - 78, 92); tourelle(t, CX + 86, 74, 30, 8, 22, 'C'); parapet(t, 93, 90, 6); massif(t, CX - 66, 95, 14, 21); massif(t, CX + 34, 98, 16, 8);
  terrasse(t, 40, 71, 5); couronne(t); tourelle(t, CX - 66, 26, 24, 7, 20); parapet(t, 40, 71, 5); massif(t, CX + 40, 43, 16, 33); massif(t, CX - 40, 44, 11, 15);
  liane(t, CX - 99, 168, 24, 1); liane(t, CX + 80, 104, 15, 5); liane(t, CX + 58, 50, 11, 2);
  if (ST.couronne === 'chantier') { t.r(CX - 50, 12, 1, 6, 'O'); caisse(t, CX - 57, 17); }
  if (ST.couronne === 'cerisier') for (let i = 0; i < 46; i++) { const x = Math.round(-150 + 290 * h2(i, 41)), y = Math.round(14 + 190 * h2(i, 57)); t.px(CX + x, y, i % 3 ? 'Ղ' : 'Ձ').px(CX + x + 1, y, 'Ձ'); }
  if (ST.couronne === 'brasier') for (let i = 0; i < 30; i++) { const x = Math.round(-130 + 260 * h2(i, 23)), y = Math.round(4 + 150 * h2(i, 31)); if (M.C.slice(0, 6).includes(t.lit(CX + x, y))) t.px(CX + x, y, i % 3 ? 'v' : 'w'); }
  ballon(t, 232, 118);
  // mer de nuages au premier plan
  t.plan = 0;
  t.nuage(banc([[-252, 236, 27], [-204, 233, 22], [-156, 240, 30], [-104, 234, 24], [-50, 239, 28], [4, 232, 24], [58, 238, 30], [118, 234, 23], [172, 240, 30], [232, 234, 25], [284, 240, 26], [332, 246, 24], [380, 248, 24], [428, 243, 24], [474, 235, 26], [512, 232, 22]], 2), moment === 'soir' ? tons(7, 6, 6, 5, 4) : tons(7, 6, 6, 5, 4));
  for (const [x, y] of [[196, 96], [206, 91], [184, 90]]) t.s(x, y, (moment === 'nuit' || moment === 'soir' ? 'h...h\n.h.h.\n..h..' : 'b...b\n.b.b.\n..b..'));
  return t;
}
