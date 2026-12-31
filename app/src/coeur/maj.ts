import { useSyncExternalStore } from 'react';
import type { Nouvelle, Pont } from './pont.ts';

/** La version installée, celle de tauri.conf.json. */
declare const __VERSION__: string | undefined;
export const VERSION = typeof __VERSION__ === 'string' ? __VERSION__ : '0.0.0';
const CLE = 'babel.maj', JOUR = 86_400_000;

/** Gardé sur l'appareil. `vue` : la dernière vérification réussie. */
interface Garde { coupee: boolean; vue: number; nouvelle: Nouvelle | null }

export function plusRecente(a: string, b: string): boolean {
  const [x, y] = [a, b].map((v) => v.split('.').map(Number)) as [number[], number[]];
  for (let i = 0; i < 3; i++) if ((x[i] ?? 0) !== (y[i] ?? 0)) return (x[i] ?? 0) > (y[i] ?? 0);
  return false;
}
/** Une vérification par jour au plus, jamais si elle est coupée. Une horloge reculée ne la bloque pas. */
export const aVerifier = (g: Garde, maintenant: number) => !g.coupee && (maintenant - g.vue >= JOUR || g.vue > maintenant);

function lire(): Garde {
  let g: Partial<Garde> = {};
  try { g = JSON.parse(localStorage.getItem(CLE) ?? '{}'); } catch { /* repartir de zéro */ }
  // Une fois l'app à jour, la nouvelle version n'en est plus une.
  return { coupee: !!g.coupee, vue: Number(g.vue) || 0, nouvelle: g.nouvelle && plusRecente(g.nouvelle.version, VERSION) ? g.nouvelle : null };
}
let garde = lire();
const abonnes = new Set<() => void>();
function poser(x: Partial<Garde>) { garde = { ...garde, ...x }; localStorage.setItem(CLE, JSON.stringify(garde)); abonnes.forEach((f) => f()); }

export const useMaj = () => useSyncExternalStore((f) => { abonnes.add(f); return () => { abonnes.delete(f); }; }, () => garde);
export const couperMaj = (coupee: boolean) => poser(coupee ? { coupee, nouvelle: null } : { coupee, vue: 0 });

export async function chercherMaj(pont: Pont): Promise<Nouvelle | null> {
  const n = await pont.majChercher(), nouvelle = n && plusRecente(n.version, VERSION) ? n : null;
  poser({ vue: Date.now(), nouvelle });
  return nouvelle;
}
/** Au démarrage et au retour dans l'app. Sans réseau, on n'en parle pas : la prochaine fois suffira. */
export const verifierMaj = (pont: Pont) => { if (aVerifier(garde, Date.now())) chercherMaj(pont).catch(() => {}); };
