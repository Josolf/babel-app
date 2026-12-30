/** Tout ce que l'interface peut demander au système. Mis en œuvre par Rust, ou par une démonstration dans un navigateur. */
export interface Reponse { statut: number; corps: any; hors_ligne: boolean; date: number; reprise?: number | null; reste?: number | null }
export interface Connexion { depot: string; partage: string; connecte: boolean; origine: 'jeton' | 'gh' | null; gh: boolean }
export type Origine = { type: 'blob'; sha: string; depot?: string } | { type: 'release'; depot: string; fichier: number } | { type: 'source'; depot: string };
export interface Envoye { id: number; nom: string; taille: number; sha256: string }
export interface Choisi { chemin: string; nom: string; taille: number }
export interface Avancement { id: string; recu: number; total: number | null }
export interface Paquet { id: string; nom: string }
export interface Piece { nom: string; origine: Origine; sha256?: string }

export interface PontApi { api(methode: string, chemin: string, corps?: unknown, cacheDabord?: boolean): Promise<Reponse>; texte(sha: string, depot?: string): Promise<string> }

export interface Pont extends PontApi {
  /** L'app Android : tout se lit et se modifie ; installer, partager et faire une copie de secours restent sur le PC. */
  telephone?: boolean;
  connexion(): Promise<Connexion>;
  connecter(jeton: string | null, depot?: string): Promise<void>;
  creerDepot(nom: string, publique: boolean): Promise<string>;
  deconnecter(): Promise<void>;
  telecharger(d: { id: string; origine: Origine; nom: string; sha256?: string | null; taille?: number | null }): Promise<string>;
  annuler(id: string): Promise<void>;
  montrer(chemin: string): Promise<void>;
  ouvrir(url: string): Promise<void>;
  choisirFichiers(): Promise<Choisi[]>;
  lireChoisi(chemin: string): Promise<string>;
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
  /** `depot` : pour une image d'un autre dépôt que l'archive. */
  urlImage(sha: string, nom: string, depot?: string): string;
  suivre(f: (a: Avancement) => void): () => void;
}

export type Genre = 'hors_ligne' | 'jeton' | 'refuse' | 'limite' | 'introuvable' | 'conflit' | 'saisie' | 'annule' | 'corrompu' | 'a_rechoisir' | 'autre' | (string & {});

export class Souci extends Error {
  genre: Genre;
  constructor(genre: Genre, message: string) { super(message); this.genre = genre; }
}

/** Toute erreur, d'où qu'elle vienne, sous une forme affichable. */
export function souci(e: unknown): Souci {
  if (e instanceof Souci) return e;
  if (e && typeof e === 'object' && 'genre' in e && 'message' in e) return new Souci(String(e.genre), String(e.message));
  return new Souci('autre', e instanceof Error ? e.message : String(e));
}

/** Interroge GitHub et transforme les refus en messages clairs. */
export async function demander(pont: PontApi, methode: string, chemin: string, corps?: unknown, cacheDabord = false): Promise<Reponse> {
  const r = await pont.api(methode, chemin, corps, cacheDabord);
  if (r.statut >= 200 && r.statut < 300) return r;
  const detail = typeof r.corps?.message === 'string' ? r.corps.message : '';
  if (r.statut === 401) throw new Souci('jeton', "Le jeton GitHub a expiré ou a été supprimé. Il faut en créer un nouveau.");
  if ((r.statut === 403 || r.statut === 429) && (r.reste === 0 || r.statut === 429 || /rate limit/i.test(detail))) {
    const h = r.reprise ? new Date(r.reprise * 1000).toLocaleTimeString('fr', { hour: '2-digit', minute: '2-digit' }) : null;
    throw new Souci('limite', `GitHub limite le nombre de demandes. ${h ? `Réessayer après ${h}.` : 'Réessayer dans quelques minutes.'}`);
  }
  if (r.statut === 403) throw new Souci('refuse', "Le jeton n'a pas le droit de faire ça. Il lui faut la permission « Contents » en lecture et écriture.");
  if (r.statut === 404) throw new Souci('introuvable', "Introuvable sur GitHub, ou le jeton n'y a pas accès.");
  if (r.statut === 409 || r.statut === 422) throw new Souci('conflit', detail || 'GitHub a refusé la modification.');
  throw new Souci('autre', `GitHub a répondu ${r.statut}. ${detail}`.trim());
}
