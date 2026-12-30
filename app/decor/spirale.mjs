// La tour par défaut.
import { CX, DX, G, H, L, Toile, borne, decor, eclat, ecume, h2, lum, metal, mix, mod, salle, socle, ton, tuyau } from './scene.mjs';
import { PIECES } from './pieces.mjs';
const O = G.or, S = G.argent, F = G.fer, V = G.verre, P = G.roche;

// La Spirale : la plus proche de la carte. Un cône, une bande de laiton qui monte en vis, des verrières de fer entre les tours.
export function spirale(moment) {
  const t = new Toile(L, H, DX);
  const m = decor(t, moment, { astres: { jour: null, soir: [150, 182, 24] }, rayons: true, reflets: [[CX - 40, 60, O[4], O[5]]] }); t.plan = 1;
  const { feux } = m;
  // la vis : hauteur déroulée v, inclinaison, et courbure qui s'inverse en montant (on est au pied de la tour)
  const pied = 184, Rv = (v) => 61 + 45 * borne(v / pied, 0, 1.1) ** 1.9, courbe = (v) => mix(-6, 7, borne(v / pied, 0, 1)), pente = 7, PAS = 56, haut = (v, u) => v + courbe(v) * Math.sqrt(1 - u * u) - pente * u;
  const zone = (v) => { const k = mod(v - 9, PAS); return k < 39 ? ['verre', k, 39] : ['laiton', k - 39, PAS - 39]; };
  for (let y = 0; y < pied + 10; y++) for (let x = -110; x <= 110; x++) {
    let v = y; for (let i = 0; i < 5; i++) { const u = borne(x / Rv(v), -1, 1); v = y - courbe(v) * Math.sqrt(1 - u * u) + pente * u; }
    const R = Rv(v), u = x / (R + 0.5); if (Math.abs(u) > 1 || v > pied) continue; const s = Math.asin(u) * R * 1.02, [q, k, h] = zone(v), l = borne(metal(u), 0, 1); let c;
    if (q === 'verre') {
      const n = 18, q1 = (xx) => Math.asin(borne(xx / (R + 0.5), -1, 1)) / Math.PI * n + 40, q0 = q1(x), f = q0 - Math.floor(q0), passe = (e) => Math.floor(q1(x) + e) !== Math.floor(q1(x + 1) + e), arc = k < 10 ? 0.5 * Math.sqrt(borne(1 - ((10 - k) / 10) ** 1.7, 0, 1)) : 1;
      const ciel = u < -0.72 ? 2 : u < -0.3 ? 4 : u < 0.05 ? 3 : u < 0.6 ? 2 : 1, bande = mod(Math.asin(u) * R * 0.8 + k, 38) < 10 ? 1 : 0, g = borne(ciel + bande - (k < 13 ? 1 : 0), 0, 5);
      c = passe(0) ? F[u < -0.4 ? 3 : 1] : Math.abs(f - 0.5) > arc ? F[u < -0.4 ? 3 : 2] : Math.abs(f - 0.5) > arc - 0.13 && k < 10 ? F[1] : Math.abs(u) < 0.86 && k > 11 && (passe(k / 12) || passe(-k / 12)) ? (g > 1 ? V[g - 2] : F[2]) : V[g];
    } else {
      const M = 15, m = mod(s, M), m2 = feux; // un panneau : montant d'argent, aile de laiton pliée, fente noire
      if (m < 2) c = ton(S, l + (m < 1 ? 0.1 : -0.3)); else { const pli = m < 6 ? 0.16 : -0.06, fente = m > 6 && m < 12 && k > 5 && k < h - 5; c = fente ? (m < 7 ? O[1] : m2 && h2(Math.floor(s / M) + 40, Math.floor(v / PAS) + 3) > 0.55 ? (m < 8.5 ? 'v' : 'w') : '0') : ton(O, borne(l * 0.92 + pli - (k % 3 === 2 && m < 6 ? 0.12 : 0) - (m > 13 ? 0.18 : 0), 0.12, 0.95)); }
    }
    const bord = q === 'laiton' ? Math.min(k, h - k) : 9; if (bord < 3) c = ton(O, borne(l + (k < h / 2 ? [0.25, 0.1, -0.35] : [-0.4, 0.05, 0.25])[Math.floor(bord)], 0.05, 1));
    t.px(CX + x, y, c);
  }
  // les six salles, qui montent en suivant la vis
  const cadre = [[O[2], O[1]], [O[7], O[5]], [O[5], O[3]], [F[0], F[0]]];
  for (const [n, d, w, noms] of [[0, 4, 46, ['logiciels', 'mes-outils']], [1, 4, 50, ['modeles-3d', 'configurations']], [2, 4, 56, ['scripts', 'procedures']]]) {
    const v = n * PAS + 9 + d, R = Rv(v + 16); for (const k of [-1, 1]) { const cx = k * (w / 2 + 5), y = Math.round(haut(v, cx / R)); salle(t, CX + cx - w / 2, y, w, 32, PIECES[noms[k < 0 ? 0 : 1]], 'ogive', cadre); }
  }
  // socle, puis rampe dorée qui descend vers la digue
  socle(t, CX, pied - 1, 214, 112, 122, { bombe: 8 });
  for (let x = -230; x <= 134; x++) { const k = (x + 230) / 364, y = Math.round(208 - 20 * borne((x + 60) / 190, 0, 1) ** 1.5 + 12 * Math.sqrt(borne(1 - (x / 150) ** 2, 0, 1))), l = lum(x / 150); const f = y + 3; for (let j = f; j < 230; j++) if (j < f + 26 - 8 * k) { const m = mod(x + 14, 42) - 21, d = Math.hypot(m / 17, (f + 17 - j) / 12); t.px(CX + x, j, ton(P, l * 0.85 + (d < 1 ? -0.3 : d < 1.15 ? 0.18 : (j - f) % 5 === 4 ? -0.1 : 0))); } [1, 0.85, 0.6, 0.3].forEach((c, i) => t.px(CX + x, y + i, ton(O, borne(c - 0.25 + l * 0.3, 0, 1)))); }
  // le jeu d'orgue de la digue et la lanterne
  for (let i = 0; i < 9; i++) tuyau(t, CX - 222 + i * 7, 178 - Math.round(i * 3.6) + (i > 6 ? (i - 6) * 5 : 0), 208, 6);
  t.r(CX - 226, 206, 72, 3, O[5]).r(CX - 226, 206, 72, 1, O[7]).r(CX - 226, 209, 72, 1, O[1]);
  const lanterne = (x, y) => { t.r(x - 5, y, 11, 28, O[4]).r(x - 5, y, 2, 28, O[6]).r(x + 3, y, 3, 28, O[2]).r(x - 3, y + 4, 6, 12, F[0]).r(x - 2, y + 6, 4, 9, 'v').r(x - 1, y + 7, 2, 7, 'x').r(x - 7, y - 2, 15, 2, O[6]).r(x - 7, y, 15, 1, O[1]); for (let j = 0; j < 14; j++) { const w = Math.round(6 * (1 - j / 14) ** 0.8); t.r(x - w, y - 3 - j, w * 2 + 1, 1, S[3]).r(x - w, y - 3 - j, w, 1, S[5]); } t.r(x, y - 22, 1, 6, O[6]); };
  lanterne(CX - 146, 184); lanterne(CX + 129, 172);
  t.plan = 0;
  for (const [x, y, r] of [[-180, 60, 3], [-96, 112, 2], [-20, 50, 2], [60, 118, 3], [150, 60, 2], [206, 104, 3], [262, 36, 2], [280, 148, 3], [470, 60, 3], [494, 120, 2], [448, 20, 2], [462, 158, 2], [170, 164, 2], [CX - 190, 150, 3]]) eclat(t, x, y, r, m.C[7], m.C[6]);
  ecume(t, CX - 230, CX + 136, 228, m.M);
  return t;
}
