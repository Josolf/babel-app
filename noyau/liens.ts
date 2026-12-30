import type { Catalogue } from './types.ts';
import { depotDe } from './types.ts';

/** Adresses à contrôler : sites et dépôts des fiches, puis liens écrits dans les guides. */
export function adresses(catalogue: Catalogue, lire: (chemin: string) => string): Map<string, string[]> {
  const sortie = new Map<string, string[]>();
  const noter = (url: string, fiche: string) => { const l = sortie.get(url) ?? []; if (!l.includes(fiche)) l.push(fiche); sortie.set(url, l); };
  for (const e of catalogue.entrees) {
    if (e.etat === 'archive') continue;
    const depot = depotDe(e.source), fiche = `${e.categorie}/${e.id}`;
    if (depot) noter(`https://github.com/${depot}`, fiche);
    if (e.source.type === 'lien') noter(e.source.url, fiche);
    if (e.source.type === 'winget' && e.source.lien) noter(e.source.lien, fiche);
    // Hors des blocs de code : une commande contient souvent une adresse d'exemple.
    const guide = lire(`${fiche}/README.md`).replace(/```[\s\S]*?```/g, '').replace(/`[^`\n]*`/g, '');
    for (const m of guide.matchAll(/\]\((https:\/\/[^)\s]+)\)/g)) {
      const url = m[1]!.replace(/#.*$/, '');
      // Les pages de réglages répondent « introuvable » à qui n'est pas connecté.
      if (!url.startsWith('https://github.com/settings/')) noter(url, fiche);
    }
  }
  return sortie;
}

/** « mort » : la page n'existe plus. Un refus (403, 429) ou une panne passagère ne compte pas. */
export async function controler(url: string, jeton?: string): Promise<'bon' | 'mort' | 'inconnu'> {
  const depot = /^https:\/\/github\.com\/([^/]+\/[^/]+)$/.exec(url)?.[1];
  for (let essai = 0; essai < 2; essai++) {
    try {
      const r = await fetch(depot ? `https://api.github.com/repos/${depot}` : url, {
        headers: { 'user-agent': 'babel-liens', ...(depot && jeton ? { authorization: `Bearer ${jeton}` } : {}) }, signal: AbortSignal.timeout(20_000),
      });
      await r.body?.cancel();
      if (r.ok) return 'bon';
      if (r.status === 404 || r.status === 410) return 'mort';
    } catch { /* nouvel essai */ }
  }
  return 'inconnu';
}

