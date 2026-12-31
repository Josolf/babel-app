import type { Lecteur } from '../../../noyau/examiner.ts';
import type { Choisi, Pont } from './pont.ts';

const MORCEAU = 4 << 20;
/** Un fichier choisi, lu par morceaux : seul ce que le contrôle demande est chargé. */
export const lecteurDe = (pont: Pont, c: Choisi): Lecteur => ({
  taille: c.taille,
  async lire(debut, fin) {
    const r = new Uint8Array(Math.max(0, fin - debut)); let p = 0;
    while (p < r.length) { const x = await pont.lireMorceau(c.chemin, debut + p, Math.min(fin, debut + p + MORCEAU)); if (!x.length) break; r.set(x, p); p += x.length; }
    return r.subarray(0, p);
  },
});
