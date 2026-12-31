import { demander, Souci, type PontApi } from './pont.ts';

export interface Readme { depot: string; texte: string; dossier: string; arbre: Map<string, { sha: string; taille: number }>; horsLigne: boolean }

const texteDe64 = (b: string) => new TextDecoder().decode(Uint8Array.from(atob(b.replace(/\s/g, '')), (c) => c.charCodeAt(0)));

/** Le README d'un autre dépôt, avec de quoi retrouver ses images. `null` s'il n'en a pas. */
export async function lireReadme(pont: PontApi, depot: string): Promise<Readme | null> {
  let r;
  try { r = await demander(pont, 'GET', `repos/${depot}/readme`); }
  catch (e) { if (e instanceof Souci && e.genre === 'introuvable') return null; throw e; }
  const a = await demander(pont, 'GET', `repos/${depot}/git/trees/HEAD?recursive=1`).catch(() => null);
  const arbre = new Map<string, { sha: string; taille: number }>((a?.corps.tree ?? []).filter((n: any) => n.type === 'blob').map((n: any) => [n.path, { sha: n.sha, taille: n.size ?? 0 }]));
  const chemin = r.corps.path as string;
  return { depot, texte: texteDe64(r.corps.content), dossier: chemin.includes('/') ? chemin.slice(0, chemin.lastIndexOf('/')) : '', arbre, horsLigne: r.hors_ligne };
}

/** Le chemin, dans le dépôt, d'une adresse écrite dans le README. `null` si elle mène ailleurs. */
export function cheminDans(r: Pick<Readme, 'depot' | 'dossier'>, adresse: string): string | null {
  let c = adresse.split(/[?#]/)[0]!;
  const m = /^https:\/\/(?:github\.com|raw\.githubusercontent\.com)\/([^/]+\/[^/]+)\/(?:(?:raw|blob)\/)?(?:refs\/heads\/)?[^/]+\/(.+)$/.exec(c);
  if (m) { if (m[1]!.toLowerCase() !== r.depot.toLowerCase()) return null; c = `/${m[2]}`; }
  else if (/^[a-z][a-z0-9+.-]*:|^\/\//i.test(c)) return null;
  try { c = decodeURIComponent(c); } catch { /* adresse gardée telle quelle */ }
  const parts: string[] = [];
  for (const p of (c.startsWith('/') ? c : `${r.dossier}/${c}`).split('/')) {
    if (p === '..') { if (!parts.length) return null; parts.pop(); } else if (p && p !== '.') parts.push(p);
  }
  return parts.join('/');
}

const IMAGE = /\.(avif|webp|png|jpe?g|gif|svg)$/i;

/** Les images du README, dans l'ordre, sans les badges ni celles d'autres sites. */
export function imagesDuReadme(r: Readme): { chemin: string; sha: string; legende: string }[] {
  const vues = new Map<string, { chemin: string; sha: string; legende: string }>();
  const note = (src: string, alt: string) => {
    const chemin = cheminDans(r, src), n = chemin && IMAGE.test(chemin) ? r.arbre.get(chemin) : undefined;
    if (chemin && n && !vues.has(chemin)) vues.set(chemin, { chemin, sha: n.sha, legende: alt });
  };
  const balises = /!\[([^\]]*)\]\(\s*<?([^)\s>]+)>?[^)]*\)|<img\b([^>]*)>/gi;
  for (const m of r.texte.matchAll(balises)) {
    if (m[2]) note(m[2], m[1] ?? '');
    else { const attr = (n: string) => new RegExp(`\\b${n}\\s*=\\s*(["'])(.*?)\\1`, 'i').exec(m[3] ?? '')?.[2] ?? ''; note(attr('src'), attr('alt')); }
  }
  return [...vues.values()];
}
