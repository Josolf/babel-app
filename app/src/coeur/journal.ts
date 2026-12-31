/** Le journal technique : de quoi dépanner l'app. Il reste sur l'appareil, sept jours au plus.
 *  Il n'accepte que des nombres et des mots d'une liste fermée : un titre, un texte, un nom de dépôt ou un jeton n'y entre pas, même par erreur. */
import { t } from '../../../noyau/textes.ts';
import type { Pont } from './pont.ts';

const CLE = 'babel.journal', JOURS = 7, LIGNES = 400;

const ROUTES = ['repos', 'git', 'trees', 'blobs', 'commits', 'refs', 'heads', 'main', 'ref', 'releases', 'assets', 'latest', 'tags', 'contents', 'readme', 'user', 'zipball', 'compare'];
const PONT = ['api', 'texte', 'connexion', 'connecter', 'creerDepot', 'deconnecter', 'telecharger', 'annuler', 'montrer', 'ouvrir', 'choisirFichiers', 'lireChoisi', 'lireMorceau', 'envoyer', 'copier', 'exporter', 'pdf', 'wingetInstalles', 'wingetInstaller', 'brouillons', 'brouillonEcrire', 'brouillonSupprimer', 'cacheTaille', 'cacheVider', 'acces', 'majChercher', 'majTelecharger', 'majInstaller', 'moteur', 'recuperer', 'exporterClair', 'changerDepot'];
/** Ce qu'on demande au moteur : le nom de la demande, jamais son contenu. */
const MOTEUR = ['etat', 'creer.preparer', 'creer.publier', 'phrase.preparer', 'phrase.changer', 'ouvrir.phrase', 'fermer', 'charger', 'accepter', 'fiche', 'empreinte', 'publier', 'jumelage.creer', 'jumelage.attendre', 'jumelage.accepter', 'jumelage.annuler', 'demande.envoyer', 'demande.finir', 'qr.lire', 'photo', 'appareils.renommer', 'appareils.retirer', 'rechiffrer', 'verifier', 'alleger', 'menage'];
const MOTS = new Set<string>([...ROUTES, ...PONT, ...MOTEUR, ...Object.keys(t.natif),
  'debut', 'page', 'appel', 'refus', 'erreur', 'archive', 'partage', 'autre', 'cache', 'windows', 'telephone', 'demonstration', 'GET', 'POST', 'PUT', 'PATCH', 'DELETE',
  'accueil', 'recherche', 'fiche', 'parcours', 'nouveau', 'modifier', 'reglages', 'conversion', 'appareils', 'corbeille',
  'hors_ligne', 'jeton', 'refuse', 'limite', 'introuvable', 'conflit', 'saisie', 'annule', 'corrompu', 'a_rechoisir', 'autorisation', 'absent', 'interdit', 'existe', 'disque', 'trop_gros', 'winget', 'depot_absent', 'ferme', 'recul', 'version',
  'Error', 'TypeError', 'RangeError', 'ReferenceError', 'SyntaxError', 'URIError', 'EvalError', 'AggregateError', 'DOMException', 'Souci']);
/** Un mot connu, un nombre, une version, ou un endroit du programme comme « index-Ab12.js:1:345 ». */
const FORMES = /^(?:-?\d{1,15}(?:\.\d{1,6}){0,2}|(?:index|scene3d|3MFLoader|STLLoader|OrbitControls|window|event|core)(?:-[\w-]{8})?\.js:\d+:\d+)$/;
export const mot = (x: string | number) => { const s = String(x); return MOTS.has(s) || FORMES.test(s) ? s : '?'; };

type Ligne = [date: number, ...mots: string[]];
let lignes: Ligne[] = lire(), minuterie: ReturnType<typeof setTimeout> | 0 = 0;

function lire(): Ligne[] {
  try {
    const l = JSON.parse(localStorage.getItem(CLE) ?? '[]') as unknown;
    // Relu avec les mêmes règles : un journal abîmé ou modifié ne ramène rien d'autre.
    return trier(Array.isArray(l) ? l.filter((x): x is Ligne => Array.isArray(x) && Number.isFinite(x[0])).map(([d, ...m]) => [d, ...m.map((y) => mot(y))]) : [], Date.now());
  } catch { return []; }
}
export function trier(l: Ligne[], maintenant: number): Ligne[] { return l.filter(([d]) => d <= maintenant + 60_000 && maintenant - d < JOURS * 86_400_000).slice(-LIGNES); }

function enregistrer() { clearTimeout(minuterie || undefined); minuterie = 0; lignes = trier(lignes, Date.now()); try { localStorage.setItem(CLE, JSON.stringify(lignes)); } catch { /* plein : le journal n'empêche rien */ } }
export function noter(...mots: (string | number)[]) {
  lignes.push([Date.now(), ...mots.slice(0, 8).map(mot)]);
  minuterie ||= setTimeout(enregistrer, 3000);
}
export const lireJournal = () => { lignes = trier(lignes, Date.now()); return lignes.map(([d, ...m]) => `${new Date(d).toISOString().slice(0, 19).replace('T', ' ')}  ${m.join(' ')}`).join('\n'); };
export function effacerJournal() { lignes = []; enregistrer(); }

/** « repos/camille/babel/git/trees/main?recursive=1 » devient « archive git trees main ». */
export function route(chemin: string, depot: string, partage: string): string[] {
  const p = chemin.split(/[?#]/)[0]!.split('/'), lieu = p[0] === 'repos' ? [`${p[1]}/${p[2]}` === depot ? 'archive' : `${p[1]}/${p[2]}` === partage ? 'partage' : 'autre'] : [];
  return [...lieu, ...p.slice(lieu.length ? 3 : 0).filter((x) => ROUTES.includes(x))].slice(0, 4);
}

/** Le même pont, dont chaque appel laisse une ligne : son nom, sa durée, et le genre du refus. */
export function observer(pont: Pont): Pont {
  let depot = '', partage = '';
  const r = { ...pont } as Record<string, unknown>;
  for (const nom of PONT) {
    const f = (pont as unknown as Record<string, ((...a: unknown[]) => Promise<unknown>) | undefined>)[nom];
    if (!f) continue;
    r[nom] = async (...a: unknown[]) => {
      const t0 = performance.now(), quoi = nom === 'api' ? [String(a[0]), ...route(String(a[1]), depot, partage)] : nom === 'moteur' ? [nom, String(a[0])] : [nom], cache = nom === 'api' && a[3] === true;
      try {
        const v = await f.apply(pont, a);
        if (nom === 'connexion') ({ depot, partage } = v as { depot: string; partage: string });
        // Les lectures ordinaires de textes et de brouillons rempliraient le journal sans rien apprendre.
        if (nom === 'api' && !cache) { const x = v as { statut: number; hors_ligne: boolean }; noter('appel', ...quoi, x.statut, Math.round(performance.now() - t0), ...(x.hors_ligne ? ['hors_ligne'] : [])); }
        else if (!/^(api|texte|connexion|acces|lire|brouillon|cacheTaille)/.test(nom) && !/^(fiche|empreinte|jumelage.attendre|demande.finir)$/.test(quoi[1] ?? '')) noter('appel', ...quoi, Math.round(performance.now() - t0));
        return v;
      } catch (e) {
        const x = (e && typeof e === 'object' ? e : {}) as { genre?: string; code?: string };
        if (!cache) noter('refus', ...quoi, x.genre ?? 'autre', x.code ?? 'autre');
        throw e;
      }
    };
  }
  return r as unknown as Pont;
}

/** Une erreur du programme : son type et son endroit, jamais son message, qui pourrait citer une fiche. */
function noterErreur(e: unknown, endroit = '') {
  const pile = e instanceof Error ? /([\w-]+\.js):(\d+):(\d+)/.exec(e.stack ?? '') : null;
  noter('erreur', e instanceof Error || e instanceof DOMException ? e.name : 'autre', pile ? `${pile[1]}:${pile[2]}:${pile[3]}` : endroit);
}
export function surveiller(version: string, lieu: 'windows' | 'telephone' | 'demonstration') {
  noter('debut', version, lieu);
  addEventListener('error', (e) => noterErreur(e.error, `${e.filename?.split('/').pop()}:${e.lineno}:${e.colno}`));
  addEventListener('unhandledrejection', (e) => noterErreur(e.reason));
  addEventListener('pagehide', enregistrer);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden' && minuterie) enregistrer(); });
}
