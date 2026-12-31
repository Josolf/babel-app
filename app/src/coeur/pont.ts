import { langue, t } from '../../../noyau/textes.ts';
/** Tout ce que l'interface peut demander au système. Mis en œuvre par Rust, ou par une démonstration dans un navigateur. */
export interface Reponse { statut: number; corps: any; hors_ligne: boolean; date: number; reprise?: number | null; reste?: number | null }
export interface Connexion { depot: string; partage: string; connecte: boolean; origine: 'jeton' | 'gh' | null; gh: boolean }
export type Origine = { type: 'blob'; sha: string; depot?: string } | { type: 'release'; depot: string; fichier: number } | { type: 'source'; depot: string } | { type: 'archive'; id: string; jeton: string; nom: string };
export interface Envoye { id: number; nom: string; taille: number; sha256: string }
export interface Choisi { chemin: string; nom: string; taille: number }
export interface Avancement { id: string; recu: number; total: number | null }
export interface Paquet { id: string; nom: string }
export interface Piece { nom: string; origine: Origine; sha256?: string }

/** Une version de Babel plus récente que celle-ci. */
export interface Nouvelle { version: string; notes: string }

export interface PontApi { api(methode: string, chemin: string, corps?: unknown, cacheDabord?: boolean): Promise<Reponse>; texte(sha: string, depot?: string): Promise<string> }

export interface Pont extends PontApi {
  /** L'app Android : tout se lit et se modifie ; installer, partager et faire une copie de secours restent sur le PC. */
  telephone?: boolean;
  connexion(): Promise<Connexion>;
  connecter(jeton: string | null, depot?: string): Promise<void>;
  creerDepot(nom: string, publique: boolean): Promise<string>;
  /** `garder` : seulement remplacer le jeton. La clé de l'archive reste sur l'appareil. */
  deconnecter(garder?: boolean): Promise<void>;
  telecharger(d: { id: string; origine: Origine; nom: string; sha256?: string | null; taille?: number | null }): Promise<string>;
  annuler(id: string): Promise<void>;
  montrer(chemin: string): Promise<void>;
  ouvrir(url: string): Promise<void>;
  choisirFichiers(): Promise<Choisi[]>;
  lireChoisi(chemin: string): Promise<string>;
  /** Une partie d'un fichier choisi, 8 Mo au plus. */
  lireMorceau(chemin: string, debut: number, fin: number): Promise<Uint8Array>;
  envoyer(d: { id: string; release: number; chemin: string; nom: string; partage: boolean }): Promise<Envoye>;
  copier(d: { id: string; origine: Origine; nom: string; release: number; partage: boolean }): Promise<Envoye>;
  exporter(d: { id: string; page: string; pieces: Piece[]; nom: string }): Promise<string>;
  pdf(nom: string): Promise<string>;
  wingetInstalles(): Promise<Paquet[]>;
  wingetInstaller(ids: string[]): Promise<void>;
  brouillons(): Promise<any[]>;
  brouillonEcrire(id: string, contenu: unknown): Promise<void>;
  brouillonSupprimer(id: string): Promise<void>;
  cacheTaille(): Promise<number>;
  cacheVider(): Promise<void>;
  /** Ce que GitHub a dit du jeton dans ses réponses, sans rien lui demander. */
  acces(): Promise<{ droits: string | null; expire: string | null }>;
  majChercher(): Promise<Nouvelle | null>;
  /** Télécharge et vérifie. L'avancement est suivi sous le nom « maj ». */
  majTelecharger(): Promise<void>;
  /** Ferme l'app : enregistrer les brouillons avant. */
  majInstaller(): Promise<void>;
  /** `depot` : pour une image d'un autre dépôt que l'archive. */
  urlImage(sha: string, nom: string, depot?: string): string;
  suivre(f: (a: Avancement) => void): () => void;
  /** Une demande au moteur de l'archive chiffrée. */
  moteur(nom: string, donnees?: object): Promise<any>;
  /** Garde un fichier de GitHub sur l'appareil, le temps de le ranger dans l'archive chiffrée. */
  /** Toute l'archive en clair, dans un dossier choisi par la personne. `null` : elle a renoncé. */
  exporterClair(titre: string, suivi: string): Promise<{ chemin: string; fiches: number; fichiers: number } | null>;
  recuperer(d: { id: string; origine: Origine; nom: string; sha256?: string | null }): Promise<Choisi>;
  /** L'image d'une fiche chiffrée. `nom` : son chemin dans la fiche. */
  urlArchive(jeton: string, id: string, nom: string): string;
  /** Passe à un autre dépôt du même compte, avec le jeton déjà donné. */
  changerDepot(depot: string): Promise<void>;
}

export type Genre = 'hors_ligne' | 'jeton' | 'refuse' | 'limite' | 'introuvable' | 'conflit' | 'saisie' | 'annule' | 'corrompu' | 'a_rechoisir' | 'autorisation' | 'autre' | (string & {});

export class Souci extends Error {
  genre: Genre; valeur: string;
  constructor(genre: Genre, message: string, valeur = '') { super(message); this.genre = genre; this.valeur = valeur; }
}

/** La phrase d'une erreur envoyée par le système, qui n'en donne que le nom. */
function phraseNative(code: string, valeur: string): string {
  const p = Object.hasOwn(t.natif, code) ? t.natif[code as keyof typeof t.natif] : t.natif.systeme;
  return typeof p === 'function' ? p(valeur || code).trim() : p;
}

/** Toute erreur, d'où qu'elle vienne, sous une forme affichable. */
export function souci(e: unknown): Souci {
  if (e instanceof Souci) return e;
  if (e && typeof e === 'object' && 'genre' in e && 'code' in e) { const v = 'valeur' in e ? String(e.valeur) : ''; return new Souci(String(e.genre), phraseNative(String(e.code), v), v); }
  return new Souci('autre', t.natif.systeme(e instanceof Error ? e.message : String(e)));
}

/** Interroge GitHub et transforme les refus en messages clairs. */
export async function demander(pont: PontApi, methode: string, chemin: string, corps?: unknown, cacheDabord = false): Promise<Reponse> {
  const r = await pont.api(methode, chemin, corps, cacheDabord);
  if (r.statut >= 200 && r.statut < 300) return r;
  const detail = typeof r.corps?.message === 'string' ? r.corps.message : '';
  if (r.statut === 401) throw new Souci('jeton', t.pont.jetonGithubExpireOuEte);
  if ((r.statut === 403 || r.statut === 429) && (r.reste === 0 || r.statut === 429 || /rate limit/i.test(detail))) {
    const h = r.reprise ? new Date(r.reprise * 1000).toLocaleTimeString(langue, { hour: '2-digit', minute: '2-digit' }) : null;
    throw new Souci('limite', t.pont.githubLimiteNombreDemandes(h ? t.pont.reessayerApres(h) : t.pont.reessayerDansQuelquesMinutes));
  }
  if (r.statut === 403) throw new Souci('refuse', t.pont.jetonPasDroitFaireCa);
  if (r.statut === 404) throw new Souci('introuvable', t.pont.introuvableGithubOuJetonY);
  if (r.statut === 409 || r.statut === 422) throw new Souci('conflit', detail || t.pont.githubRefuseModification);
  throw new Souci('autre', t.pont.githubARepondu(r.statut, detail).trim());
}
