// Les six salles des catégories, en 128 x 72.
import * as m from './meubles.mjs';
const { h2 } = m;
const roue = (t, x, y, r, c = 'BCA') => { t.anneau(x, y, r, 2, c[0]); t.ligne(x - r + 1, y, x + r - 1, y, c[0]).ligne(x, y - r + 1, x, y + r - 1, c[0]).disque(x, y, 1, c[1]); t.anneau(x, y, r, 1, c[1], -3, -1.2); };
const tuyau = (t, x, y, l, vertical, c = 'tus') => { if (vertical) t.r(x, y, 5, l, c[0]).r(x + 1, y, 1, l, c[1]).r(x + 4, y, 1, l, c[2]); else t.r(x, y, l, 5, c[0]).r(x, y + 1, l, 1, c[1]).r(x, y + 4, l, 1, c[2]); };
const bride = (t, x, y, vertical) => vertical ? t.r(x - 1, y, 7, 3, 't').r(x - 1, y, 7, 1, 'u').r(x - 1, y + 2, 7, 1, 'r') : t.r(x, y - 1, 3, 7, 't').r(x, y - 1, 1, 7, 'u').r(x + 2, y - 1, 1, 7, 'r');
export const cadran = (t, x, y, r, a, bord = 'u') => { t.disque(x, y, r + 1, '0').disque(x, y, r, bord).disque(x, y, r - 1, 'h'); for (let k = 0; k < 7; k++) { const q = 2.4 + k * 0.75; t.px(x + Math.cos(q) * (r - 2), y + Math.sin(q) * (r - 2), k > 4 ? 'C' : 'N'); } t.ligne(x, y, x + Math.cos(a) * (r - 3), y + Math.sin(a) * (r - 3), 'B').px(x, y, '0'); };

export const CATEGORIES = {
  // poste de travail de nuit, ville par la fenêtre
  logiciels(t) {
    m.papier(t, 'd', 'c'); m.plinthe(t, 52, 'b', 'e'); m.parquet(t, 52, 'r', 'q', 's');
    m.fenetre(t, 33, 5, 62, 29, (x, y, w, h) => { m.nuit(t, 0)(x, y, w, h); t.disque(x + 49, y + 7, 4, 'x').disque(x + 47, y + 6, 3, 'b'); for (let k = 0, i = 0; i < w; k++) { const l = 5 + Math.floor(h2(k, 5) * 5), q = 7 + Math.floor(h2(k, 8) * 14); t.r(x + i, y + h - q, Math.min(l, w - i), q, k % 2 ? 'a' : 'b').r(x + i, y + h - q, Math.min(l, w - i), 1, 'L'); for (let j = 2; j < q - 1; j += 2) for (let z = 1; z < l - 1; z += 2) if (h2(k * 9 + z, j) > 0.55 && i + z < w) t.px(x + i + z, y + h - q + j, h2(z, j + k) > 0.6 ? 'M' : 'w'); i += l; } }, 'NOa');
    m.etagere(t, 4, 17, 23); t.s(6, 9, 'JKPPJ\nJJPPJ\nJJJJJ\nJhhhJ\nJgggJ\nJhhhJ\nIIIII\nIIIII').s(12, 9, 'CDPPC\nCCPPC\nCCCCC\nChhhC\nCgggC\nChhhC\nBBBBB\nBBBBB').s(19, 11, 'wwwww\nwpppw\nwpnpw\nwpppw\nvvvvv\nvvvvv'); m.etagere(t, 4, 33, 23); m.livres(t, 6, 33, 13, 9, 14); t.s(20, 26, '.NNN.\nN...N\nC...C\nC...C\nB...B');
    m.etagere(t, 101, 19, 23); m.livres(t, 103, 19, 12, 9, 31); t.s(116, 11, '.HH.\nHwHH\nHHHG\n.GG.\n.uu.\nttss\nttss\nttss'); t.allume(() => t.s(106, 25, '.MM...MM.\nM..M.M..M\nM...M...M\n.M.....M.\n..M...M..\n...M.M...\n....M....'));
    m.table(t, 20, 45, 88, 17);
    // trois écrans
    const ecran = (x, y, w, h, f) => { t.r(x + (w >> 1) - 2, y + h, 5, 3, 'N').r(x + (w >> 1) - 5, y + h + 2, 11, 1, 'O').r(x - 1, y - 1, w + 2, h + 2, '0'); t.allume(() => f(x, y, w, h)); };
    ecran(51, 24, 27, 18, (x, y, w, h) => { t.r(x, y, w, h, 'I').r(x, y, w, 3, 'J').r(x + 1, y + 1, 1, 1, 'C').r(x + 3, y + 1, 1, 1, 'w').r(x + 5, y + 1, 1, 1, 'H').r(x + 1, y + 4, 6, 13, 'b'); for (let j = 0; j < 5; j++) t.r(x + 2, y + 5 + j * 2, 4, 1, j === 1 ? 'K' : 'e'); for (let i = 0; i < 3; i++) t.r(x + 9 + i * 6, y + 5, 5, 5, 'CwH'[i]).r(x + 9 + i * 6, y + 5, 5, 1, 'DxH'[i]).r(x + 9 + i * 6, y + 11, 4, 1, 'K'); t.r(x + 9, y + 14, 17, 2, 'b').r(x + 9, y + 14, 11, 2, 'H'); });
    ecran(28, 27, 19, 14, (x, y, w, h) => { t.r(x, y, w, h, 'a'); for (let j = 0; j < 6; j++) t.r(x + 1 + (j % 3) * 2, y + 1 + j * 2, 4 + j * 3 % 7, 1, 'HMKwHK'[j]).r(x + 9 + (j * 5 % 4), y + 1 + j * 2, 5, 1, 'eGeMeG'[j]); });
    ecran(82, 27, 19, 14, (x, y, w, h) => { t.r(x, y, w, h, 'c'); [4, 7, 5, 9, 8, 11].forEach((q, i) => t.r(x + 1 + i * 3, y + h - 1 - q, 2, q, i % 2 ? 'M' : 'L').r(x + 1 + i * 3, y + h - 1 - q, 2, 1, 'h')); });
    t.r(55, 44, 18, 1, 'P').r(56, 45, 16, 1, 'O').r(77, 44, 3, 2, 'h').s(39, 41, 'hhh.\nhCh.\nhhhh\nhhg.'); m.plante(t, 105, 45, 6);
    t.allume(() => t.r(24, 49, 80, 1, 'M')); t.b(88, 50, 13, 17, 'N', 'O', 'a').b(26, 51, 14, 13, 's', 't', 'r').r(31, 57, 4, 1, 'u'); t.allume(() => { for (const [y, c, d] of [[54, 'K', 'J'], [61, 'M', 'L']]) t.anneau(94, y, 3, 1, c).px(94, y, d); });
    // fauteuil, de dos
    t.r(57, 48, 16, 14, 'a').r(56, 50, 18, 10, 'a').r(58, 47, 14, 1, 'e').r(58, 49, 14, 11, 'b').r(60, 50, 1, 9, 'c').r(69, 50, 1, 9, 'c').r(63, 62, 4, 5, 'N').r(56, 67, 18, 1, 'O').px(56, 68, '0').px(73, 68, '0').px(65, 68, '0').r(53, 55, 3, 2, 'N').r(74, 55, 3, 2, 'N');
    t.eclairer(2, [[64, 38, 44, 0.8], [15, 24, 17], [112, 22, 19]]);
  },
  // forge : foyer, enclume, établi
  'mes-outils'(t) {
    m.briques(t, 'k', 'i', 'l', 'j'); m.damier(t, 52, 'j', 'i'); for (const x of [0, 62, 122]) t.r(x, 0, 6, 52, 's').r(x + 1, 0, 1, 52, 't').r(x + 5, 0, 1, 52, 'q'); t.r(0, 0, 128, 5, 's').r(0, 1, 128, 1, 't').r(0, 5, 128, 1, 'q');
    // foyer
    t.poly([[17, 6], [43, 6], [52, 25], [8, 25]], 'N').poly([[17, 6], [26, 6], [20, 25], [8, 25]], 'O').r(7, 24, 47, 3, 'O').r(7, 24, 47, 1, 'P').r(7, 27, 47, 1, '0'); t.r(9, 28, 43, 25, 'l').r(9, 28, 43, 1, 'm'); for (let y = 29; y < 53; y += 5) t.r(9, y + 4, 43, 1, 'j').r(15 + (y % 2) * 6, y, 1, 4, 'j').r(45 - (y % 2) * 5, y, 1, 4, 'j');
    t.poly([[15, 53], [15, 36], [20, 31], [41, 31], [46, 36], [46, 53]], '0'); t.allume(() => { t.r(17, 46, 28, 6, 'B').r(18, 47, 26, 3, 'C'); for (const [x, h, c, l] of [[19, 7, 'C', 5], [25, 12, 'C', 6], [32, 9, 'C', 6], [39, 6, 'C', 4], [21, 5, 'v', 4], [26, 10, 'v', 4], [33, 7, 'v', 4], [27, 6, 'w', 3], [34, 4, 'w', 2], [22, 3, 'w', 2], [28, 3, 'x', 1]]) t.poly([[x, 47], [x + l / 2, 47 - h], [x + l, 47]], c); }); for (let i = 0; i < 7; i++) t.r(17 + i * 4, 50 + i % 2, 4, 3, i % 3 ? 'q' : 'i'); t.r(12, 53, 38, 4, 'm').r(12, 53, 38, 1, 'n').r(12, 56, 38, 1, 'j');
    // enclume et lame rouge
    t.r(60, 57, 18, 9, 's').r(60, 57, 18, 2, 't').r(60, 60, 18, 1, 'N').r(60, 64, 18, 1, 'N'); t.s(54, 46, '......OPPPPPPPPPPPPPPP\nOPPPPPPPPPPPPPPPPPPPPP\n.OOOOOOOOOOOOOOOOOOOOO\n...NNNNNOOOOOOOOONNNN.\n........NOOOOOOON.....\n.........NOOOOON......\n.........NOOOOON......\n........NOOOOOOON.....\n......NNNOOOOOOONNN...\n......OOOOOOOOOOOOO...\n......NNNNNNNNNNNNN...'); t.allume(() => { t.r(62, 44, 14, 2, 'v').r(63, 44, 11, 1, 'x').r(74, 45, 4, 1, 'C'); for (const [x, y, c] of [[60, 40, 'w'], [66, 36, 'x'], [72, 39, 'w'], [77, 35, 'v'], [57, 43, 'v'], [80, 41, 'w'], [69, 32, 'v'], [82, 47, 'C'], [62, 35, 'C']]) t.px(x, y, c); }); t.r(78, 45, 6, 1, 'N');
    t.s(84, 53, '.PPPPP.\nOPPPPPO\nOOOOOOO\n.t.....\n.t.....').ligne(88, 57, 92, 66, 't').ligne(89, 57, 93, 66, 's');
    // panneau d'outils
    t.r(71, 9, 48, 26, '0').r(72, 10, 46, 24, 's').r(72, 10, 46, 1, 't').r(72, 33, 46, 1, 'r'); for (let y = 14; y < 33; y += 4) for (let x = 75; x < 117; x += 4) t.px(x, y, 'r');
    t.s(75, 13, 'PPPPPPP\nhPPPPOO\nPPPPPPO\n..tu...\n..tu...\n..tu...\n..tu...\n..tu...\n..su...\n..su...\n..su...').s(84, 13, 'P...P\nPP.PP\nhPPPO\n.hPO.\n..P..\n..P..\n..P..\n..P..\n.hPO.\nhPPPO\nPP.PO\nP...O').s(91, 13, '.CD.\n.CD.\n.CC.\n.BC.\n.BB.\n..P.\n..P.\n..P.\n..P.\n..O.\n..O.').s(97, 13, 'hPPPPPPPPPPPPtu.\n.PPPPPPPPPPPPttu\n..OPPPPPPPPPPt.u\n...O.O.O.O.OOttu\n.............tt.').s(98, 21, '..PP..PP..\n.P..PP..P.\n.P..PO..P.\n..PPOPPP..\n....OP....\n...CO.B...\n..CC..BB..\n..C....B..\n..C....B..').s(110, 20, 'JK\nJK\nII\n.P\n.P\n.P\n.P\n.O');
    m.table(t, 86, 43, 40, 17); t.b(110, 36, 11, 7, 'B', 'C', 'A').r(113, 34, 5, 2, 'A').r(114, 38, 3, 2, 'w'); t.s(96, 35, '...w...\n.w.w.v.\n..www..\nwwwsvvv\n..wvv..\n.w.v.v.\n...v...'); t.r(89, 40, 6, 3, 'O').r(89, 40, 6, 1, 'P'); t.b(98, 50, 14, 11, 't', 'u', 's').r(103, 54, 4, 1, 'w');
    // chaînes et engrenage au plafond
    for (const [x, n] of [[57, 11], [67, 7]]) { for (let j = 0; j < n; j++) t.px(x + j % 2, 6 + j * 2, 'P').px(x + j % 2, 7 + j * 2, 'O'); } t.s(55, 28, '.O.\n.O.\nO.O\nO..\nO.O\n.O.');
    t.eclairer(3, [[31, 44, 36], [69, 46, 19], [98, 32, 27, 0.8]]);
  },
  // grande imprimante qui fabrique une petite tour
  'modeles-3d'(t) {
    m.tole(t, 'F', 'E', 'G'); m.plinthe(t, 52, 'E', 'F'); m.damier(t, 52, 'O', 'N');
    // mur de bobines
    const bob = (x, y, c, d) => t.disque(x, y, 5, '0').disque(x, y, 4, 'N').disque(x, y, 3, d).anneau(x, y, 3, 1, c, -3.2, 0).disque(x, y, 1, '0'); t.r(90, 8, 36, 1, 'P').r(90, 21, 36, 1, 'P').r(90, 34, 36, 1, 'P'); [['D', 'C'], ['w', 'v'], ['H', 'G'], ['K', 'J'], ['M', 'L'], ['h', 'P'], ['f', 'e'], ['u', 't'], ['C', 'B']].forEach(([c, d], k) => bob(96 + (k % 3) * 12, 10 + Math.floor(k / 3) * 13, c, d));
    // étagères de modèles
    for (const y of [16, 32]) m.etagere(t, 3, y, 32); t.s(5, 6, '......w...\n.....www..\n....wwhww.\n....w.h...\n......h...\n.vvvvvvvvv\n.wv0v0v0v.\n..vvvvvvv.\n...ttttt..').s(17, 8, '.K...K.\n.KK.KK.\n.KKKKK.\nKK0K0KK\nKKKMKKJ\n.KKKKJ.\n.KJKJJ.\n.JJJJJ.').s(27, 9, '..M..\n.MML.\nMMMLL\nMMLLL\n.MLL.\n..L..\n.LLL.').s(5, 23, 'CCCCCCCD\nCppppCDB\nCp..pCBB\nCppppCBB\nCCCCCCBB\n.......B').s(15, 22, '..HH....\n.H0HH...\nHHHHHH.H\n.HHHHHHH\n..GHHHG.\n..G..G..\n..G..G..\n.GG.GG..').s(26, 21, '.hhhhh.\nhhhhhhg\nh00h00g\nhhhhhgg\n.hg0hg.\n.hghgg.\n..ggg..\n.PPPPP.\nPPPPPPP');
    // la machine
    t.r(33, 57, 58, 9, 's').r(33, 57, 58, 2, 'u').r(33, 59, 58, 1, 'r').r(36, 61, 24, 4, 't').r(63, 61, 24, 4, 't').r(46, 62, 4, 1, 'w').r(73, 62, 4, 1, 'w');
    t.r(38, 8, 48, 49, '0').r(39, 9, 46, 47, 'N').r(39, 9, 46, 5, 'O').r(39, 9, 46, 1, 'P').r(43, 14, 38, 34, 'b').r(43, 14, 38, 1, '0').r(39, 49, 46, 7, 'O').r(39, 49, 46, 1, 'P'); t.r(44, 15, 1, 33, 'P').r(79, 15, 1, 33, 'P').r(44, 24, 36, 2, 'P').r(44, 25, 36, 1, 'O');
    t.allume(() => { t.r(46, 15, 32, 1, 'h').r(41, 51, 14, 4, '0').r(42, 52, 8, 1, 'H').r(42, 53, 11, 1, 'G').disque(79, 52, 1, 'C').px(75, 52, 'H').px(73, 52, 'H'); });
    t.b(57, 21, 10, 8, 'B', 'D', 'A').r(59, 23, 6, 3, 'N').disque(62, 24, 1, 'P').r(60, 29, 4, 1, 'O').r(61, 30, 2, 1, 'w'); m.cable(t, 62, 21, 78, 15, 2, 'O');
    t.s(50, 32, '..........xvvv..........\n.......wwwwwvvvv........\n.......wv0wv0vv.........\n.......wvvwvvvt.........\n.....wwwwwwwvvvvvv......\n......wvvvvvvvvtt.......\n......wv0vv0vv0tt.......\n......wv0vv0vv0tt.......\n......wvvvvvvvvtt.......\n...wwwwwwwwwvvvvvvvvv...\n....wvvvvvvvvvvvtttt....\n....wv00vv00vv00vttt....\n....wv00vv00vv00vttt....\n....wvvvvvvvvvvvvttt....'); t.r(46, 46, 32, 2, 'N').r(46, 46, 32, 1, 'O'); t.allume(() => t.px(61, 31, 'x').px(62, 31, 'x'));
    // devant : cube de calibration, pince, filament
    t.s(100, 55, '..HHHHHH\n.HHHHHHF\nGGGGGGFF\nGh.h.GFF\nG.h..GFF\nGh.h.GFF\nGGGGGGF.').s(14, 54, 'OPPPPPPPPPPo\n.OOOOOOOOOt.\n..tu....tu..\n..tu....tu..\n..tu....tu..\n..tu....tu..'); t.disque(20, 50, 4, 'L').anneau(20, 50, 4, 1, 'M', -3.2, 0).disque(20, 50, 1, '0'); t.r(97, 41, 24, 2, 'u').r(97, 42, 24, 1, 's');
    m.suspension(t, 19, 0, 'BCA'); t.eclairer(2, [[62, 34, 40, 0.9], [19, 20, 24], [108, 23, 24]]);
  },
  // salle des machines : cuivre, vannes, tubes
  configurations(t) {
    m.tole(t, 'k', 'i', 'l', 52, 32); m.caillebotis(t, 52, 'N', '0', 'O');
    tuyau(t, 0, 4, 128); tuyau(t, 0, 11, 50, 0, 'OPN'); tuyau(t, 11, 9, 43, 1); tuyau(t, 112, 0, 52, 1); tuyau(t, 121, 0, 52, 1, 'OPN'); tuyau(t, 24, 16, 36, 1, 'OPN'); for (const x of [20, 46, 84, 100]) bride(t, x, 4); bride(t, 11, 22, 1); bride(t, 11, 40, 1); bride(t, 112, 14, 1); bride(t, 112, 34, 1); bride(t, 24, 30, 1);
    roue(t, 13, 31, 6); roue(t, 114, 25, 6, 'JKI'); cadran(t, 27, 23, 5, -1); cadran(t, 119, 43, 5, 0.3);
    // grand cadran central
    t.disque(64, 21, 17, '0').disque(64, 21, 16, 't').anneau(64, 21, 16, 1, 'u', -3.2, -0.6).disque(64, 21, 13, '0'); t.allume(() => { t.disque(64, 21, 12, 'E').disque(64, 21, 10, 'F'); for (let k = 0; k < 11; k++) { const a = 2.5 + k * 0.43; t.ligne(64 + Math.cos(a) * 9, 21 + Math.sin(a) * 9, 64 + Math.cos(a) * 11, 21 + Math.sin(a) * 11, k > 7 ? 'C' : k > 5 ? 'w' : 'H'); } t.ligne(64, 21, 70, 14, 'x').ligne(65, 21, 70, 15, 'w').disque(64, 21, 1, 'h').r(59, 26, 11, 4, '0').r(60, 27, 2, 2, 'v').r(63, 27, 2, 2, 'v').r(66, 27, 3, 2, 'v'); });
    // tubes lumineux
    [[36, 'K', 'J', 0.7], [43, 'M', 'L', 0.35], [80, 'H', 'G', 0.85], [87, 'w', 'v', 0.5]].forEach(([x, c, d, q]) => { t.r(x, 17, 6, 2, 'u').r(x, 38, 6, 2, 'u').r(x, 39, 6, 1, 's').r(x + 1, 19, 4, 19, 'a'); t.allume(() => { const h = Math.round(19 * q); t.r(x + 1, 38 - h, 4, h, d).r(x + 2, 38 - h, 1, h, c).r(x + 1, 38 - h, 4, 1, 'h').px(x + 3, 35 - (h >> 1), c); }); });
    t.b(94, 16, 14, 20, 'N', 'O', 'a'); t.allume(() => { for (let k = 0; k < 12; k++) t.r(96 + (k % 3) * 4, 18 + Math.floor(k / 3) * 3, 2, 2, 'HHwHCHHwHHCH'[k]); }); t.r(97, 31, 8, 3, '0').r(98, 32, 4, 1, 'C');
    // pupitre incliné
    t.poly([[29, 43], [99, 43], [106, 53], [22, 53]], 'O').r(29, 43, 70, 1, 'g').r(22, 53, 84, 2, 'P').r(23, 55, 82, 11, 'N').r(23, 55, 82, 1, 'O').r(23, 65, 82, 1, '0'); for (let k = 0; k < 7; k++) { const x = 34 + k * 5; t.r(x, 45, 1, 6, '0').r(x - 1, 45 + [3, 1, 4, 0, 2, 4, 1][k], 3, 2, 'CwKHMvh'[k]); } t.b(71, 45, 7, 6, 'B', 'D', 'A'); t.disque(84, 48, 3, '0').disque(84, 48, 2, 'P').px(85, 47, 'C'); t.disque(93, 48, 3, '0').disque(93, 48, 2, 'P').px(92, 47, 'C');
    for (const [x, h, c] of [[30, 6, 'C'], [98, 7, 'w']]) t.r(x - 2, 57, 5, 5, '0').ligne(x, 59, x + 2, 59 - h, 'P').disque(x + 2, 58 - h, 1, c); for (let k = 0; k < 5; k++) t.r(40 + k * 11, 58, 8, 5, 'b').r(40 + k * 11, 58, 8, 1, '0').r(42 + k * 11, 60, 4, 1, 'O'); m.vapeur(t, 51, 11, 9, 'g'); m.vapeur(t, 107, 14, 8, 'g');
    t.eclairer(3, [[64, 26, 42, 0.85], [14, 30, 19], [114, 32, 20], [64, 50, 44, 0.4]]);
  },
  // l'alcôve du mage-programmeur
  scripts(t) {
    m.briques(t, 'd', 'b', 'e', 'c'); m.damier(t, 52, 'd', 'c'); for (const x of [40, 82]) t.r(x, 0, 6, 52, 'e').r(x + 1, 0, 1, 52, 'f').r(x + 5, 0, 1, 52, 'b').r(x - 1, 48, 8, 4, 'e').r(x - 1, 48, 8, 1, 'f'); t.r(46, 0, 36, 52, 'b'); for (let y = 0; y < 14; y++) { const l = Math.round(18 * Math.sqrt(1 - ((14 - y) / 15) ** 2)); t.r(46, y, 18 - l, 1, 'd').r(64 + l, y, 18 - l, 1, 'd').px(64 - l, y, 'f').px(63 + l, y, 'b'); }
    for (const [x, w, g] of [[2, 35, 40], [91, 35, 60]]) for (const y of [13, 26, 39]) { t.r(x, y - 11, w, 11, 'q'); m.livres(t, x + 1, y, w - 9 - (y % 4), 9, g + y); m.etagere(t, x, y, w); }
    t.s(29, 6, '..K..\n.KhK.\nKhKKJ\nKKKJJ\n.KJJ.\n.JJI.\n..I..').s(118, 31, '.hhhh.\nhhhhhg\nh0hh0g\nh0hh0g\nhhhhgg\n.hg0g.\n.hghg.').s(119, 5, '..O..\n..O..\n.OPO.\n.MMM.\nMMhMM\nMMMML\n.LLL.'); m.bougie(t, 31, 26); m.bougie(t, 121, 26, 5);
    // cercle de code
    t.allume(() => { t.anneau(64, 21, 17, 1, 'G').anneau(64, 21, 12, 1, 'H'); for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4 + 0.2; t.s(63 + Math.cos(a) * 14.500, 20 + Math.sin(a) * 14.500, ['H.H\n.H.\nH.H', 'HH.\n..H\nHH.', '.HH\nH..\n.HH', 'HHH\n.H.\n.H.', 'H..\nHH.\nH..', '.H.\nH.H\n.H.', 'H.H\nHHH\n..H', '..H\n.H.\nH..'][k]); } t.s(57, 16, '...h......h....\n..hh..h...hh...\n.hh...h....hh..\nhh...hh.....hh.\n.hh..h.....hh..\n..hh.h....hh...\n...h.h....h....'.replace(/h/g, 'x')); for (const [x, y] of [[50, 38], [78, 35], [56, 41], [73, 41], [64, 40]]) t.px(x, y, 'H'); });
    // pupitre : terminal et grimoire
    m.table(t, 36, 47, 56, 17); t.r(43, 37, 19, 1, '0').b(42, 36, 21, 11, 'n', 'p', 'l'); t.allume(() => t.r(44, 38, 14, 7, '0').r(45, 39, 5, 1, 'H').r(51, 39, 4, 1, 'G').r(47, 41, 8, 1, 'G').r(45, 43, 1, 1, 'H').r(47, 43, 3, 1, 'x')); t.r(60, 39, 1, 1, 'C').r(60, 41, 1, 3, 'l'); t.s(66, 41, '.ppppp..ppppp.\npooooppppoooop\npkkkopppokkkop\nppooooppoooopp\nBBBBBBBBBBBBBB\n.AAAAAAAAAAAA.'); m.bougie(t, 84, 47, 6); m.bougie(t, 38, 47, 4); m.cable(t, 62, 45, 68, 46, 1, 'G');
    t.b(43, 52, 13, 10, 'A', 'B', 'i').r(48, 56, 3, 1, 'w'); [[70, 66, 14, 'J', 'K'], [72, 62, 12, 'B', 'C'], [71, 58, 11, 'v', 'w']].forEach(([x, y, w, c, d]) => t.r(x, y - 1, w, 4, c).r(x, y - 1, w, 1, d).r(x + w - 3, y, 3, 2, 'p')); t.s(8, 56, '...LL...\n..LLLL..\n.LLwLLL.\n.LLLLLi.\nLLLLLLLi\nLLLLLLLi').s(104, 55, '..uuuu..\n.usssu..\n.usssu..\n.uuuuu..\n.t...t..\n.t...t..\n.t...t..');
    t.eclairer(3, [[64, 24, 38], [32, 24, 15], [122, 24, 15], [84, 42, 22], [38, 44, 18]]);
  },
  // cabine de navigation : cartes et longue-vue
  procedures(t) {
    m.planches(t, 's', 'r', 't'); m.plinthe(t, 52, 'r', 't'); m.parquet(t, 52, 's', 'r', 't'); t.r(0, 0, 128, 4, 'r').r(0, 4, 128, 1, 'q'); for (const x of [30, 94]) t.r(x, 0, 5, 52, 'r').r(x + 1, 0, 1, 52, 't').r(x + 4, 0, 1, 52, 'q');
    // hublots
    const hublot = (x, y) => { t.disque(x, y, 11, '0').disque(x, y, 10, 'u').anneau(x, y, 10, 1, 'w', -3, -0.8).disque(x, y, 8, '0'); t.allume(() => { t.disque(x, y, 7, 'I').disque(x + 2, y - 3, 2, 'x'); for (let j = 1; j < 8; j++) { const l = Math.round(Math.sqrt(56 - j * j)); t.r(x - l, y + j, l * 2, 1, j < 3 ? 'J' : 'I'); } t.r(x, y + 2, 4, 1, 'x').r(x + 1, y + 4, 2, 1, 'w').r(x - 5, y + 3, 3, 1, 'K').px(x - 4, y - 4, 'h').px(x - 1, y - 6, 'g'); }); for (let k = 0; k < 6; k++) t.px(x + Math.cos(k * 1.05) * 9, y + Math.sin(k * 1.05) * 9, 's'); }; hublot(14, 19); hublot(113, 19);
    // carte murale
    m.cadre(t, 39, 7, 50, 29); t.r(39, 7, 50, 29, 'o').r(39, 7, 50, 1, 'p').r(39, 35, 50, 1, 'n'); t.poly([[42, 10], [52, 9], [57, 13], [53, 18], [47, 17], [42, 20]], 'G').poly([[44, 26], [52, 23], [57, 29], [50, 33], [44, 32]], 'H').poly([[69, 12], [79, 9], [86, 13], [84, 21], [75, 20], [70, 17]], 'H').poly([[70, 27], [78, 25], [84, 30], [77, 33]], 'G'); t.s(74, 13, '..k..k.\n.klkklk\nkllkllk').s(61, 27, '..K..K\nKK.KK.').s(62, 9, '..B..\n.BoB.\nBo.oB\n.BoB.\n..B..'); [[47, 13], [50, 15], [53, 17], [57, 18], [60, 20], [63, 21], [66, 21], [69, 22], [72, 23], [75, 25]].forEach(([x, y]) => t.r(x, y, 2, 1, 'B')); t.s(76, 26, 'B.B\n.B.\nB.B').s(46, 9, 'CC\nC.\nk.');
    // listes punaisées
    for (const [x, y, n] of [[37, 40, 3], [82, 40, 2]]) { t.r(x, y - 1, 10, 8, 'r').r(x - 1, y - 2, 10, 8, 'h').r(x + 3, y - 2, 2, 1, 'C'); for (let k = 0; k < 3; k++) t.px(x, y + k * 2 - 0, k < n ? 'G' : 'P').r(x + 2, y + k * 2, 5, 1, 'O'); }
    // globe
    t.r(17, 60, 12, 2, 's').r(17, 60, 12, 1, 'u').r(22, 53, 2, 7, 't').r(18, 65, 10, 1, 'r').r(22, 61, 2, 4, 't').anneau(23, 44, 11, 1, 'u').disque(23, 44, 9, 'J').anneau(23, 44, 9, 2, 'K', -3.1, -1.4).poly([[17, 39], [23, 36], [26, 40], [22, 45], [17, 44]], 'H').poly([[25, 45], [31, 43], [30, 49], [26, 51]], 'G').px(19, 38, 'h').px(20, 37, 'h');
    // bureau : cartes roulées, compas, lanterne
    m.table(t, 40, 48, 49, 16); t.r(47, 45, 25, 3, 'o').r(47, 45, 25, 1, 'p').r(45, 44, 3, 4, 'n').r(71, 44, 3, 4, 'n').px(46, 45, 'l').px(72, 45, 'l').r(51, 46, 6, 1, 'B').r(60, 46, 8, 1, 'k'); t.s(53, 37, '..uu..\n..uu..\n.t..P.\n.t..P.\nt....P\nt....P\nt....P').s(78, 42, '.uuuu.\nuhhhhu\nuhBNhu\nuhhhhu\n.uuuu.'); t.b(44, 53, 14, 8, 't', 'u', 's').r(50, 56, 3, 1, 'w').b(71, 53, 14, 8, 't', 'u', 's').r(77, 56, 3, 1, 'w');
    // longue-vue
    t.ligne(108, 50, 101, 67, 's').ligne(109, 50, 110, 68, 't').ligne(110, 50, 119, 67, 's').poly([[98, 50], [100, 55], [112, 50], [110, 44]], 't').poly([[110, 42], [113, 51], [124, 45], [121, 37]], 'u').ligne(111, 43, 121, 38, 'w').ligne(99, 50, 110, 45, 'u').poly([[120, 35], [124, 46], [126, 45], [122, 34]], 'w'); t.r(6, 42, 5, 20, 't'); t.s(3, 38, '..p..p.\n.pn.pn.\n.pnppnp\npppnppn\nttttttt\nsttttts\nsttttts\nsuuuuus\nsttttts\nsttttts\nsttttts\nsttttts\n.sssss.');
    m.suspension(t, 64, 0, 'uwt'); t.eclairer(2, [[64, 26, 36], [14, 24, 20], [113, 26, 22]]);
  },
};
