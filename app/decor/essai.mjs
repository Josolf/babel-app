// Planche de contrôle : node decor/essai.mjs sortie.png [noms…]
import { Toile } from './toile.mjs';
import { SALLES } from './salles.mjs';
const [f, ...noms] = process.argv.slice(2), l = noms.length ? noms : Object.keys(SALLES), c = Math.min(l.length, 3), g = new Toile(c * 130, Math.ceil(l.length / c) * 74);
l.forEach((n, k) => { const t = new Toile(128, 72); SALLES[n](t); g.coller(t, (k % c) * 130, Math.floor(k / c) * 74); }); g.png(f, c > 2 ? 5 : 8);
