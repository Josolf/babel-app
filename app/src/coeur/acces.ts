import type { Pont } from './pont.ts';

/** `droits` : ceux d'un accès au compte entier, ou `null` pour un jeton limité. `expire` : en millisecondes. */
export interface Acces { droits: string[] | null; expire: number | null }

/** Les mots de GitHub : « gist, repo, workflow » et « 2026-03-01 12:00:00 UTC », ou « … +0100 ». */
export function lireAcces(a: { droits: string | null; expire: string | null }): Acces {
  const m = /^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2}) (?:UTC|([+-]\d{2}):?(\d{2}))$/.exec(a.expire?.trim() ?? '');
  return { droits: a.droits === null ? null : a.droits.split(',').map((x) => x.trim()).filter(Boolean), expire: m ? Date.parse(`${m[1]}T${m[2]}${m[3] ? `${m[3]}:${m[4]}` : 'Z'}`) : null };
}
export const demanderAcces = async (pont: Pont) => lireAcces(await pont.acces());

const JOURS_AVANT = 14;
/** Le jeton finit bientôt, ou est déjà fini. */
export const expireBientot = (a: Acces | null, maintenant: number) => a?.expire != null && a.expire - maintenant < JOURS_AVANT * 86_400_000;
