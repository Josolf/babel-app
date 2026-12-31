/** Une même bibliothèque, deux façons de la garder : en clair dans un dépôt GitHub (avant la 0.6), ou chiffrée par le moteur. Les pages ne voient que cette interface. */
import { composer, decouper, lireFiche } from '../../../noyau/fiche.ts';
import { categorieValide, estDans, listeCategories } from '../../../noyau/categories.ts';
import { parTitre } from '../../../noyau/index.ts';
import { t } from '../../../noyau/textes.ts';
import type { Entete, Entree, Etat, InfosCategorie } from '../../../noyau/types.ts';
import { charger, type Instantane } from './depot.ts';
import * as claire from './operations.ts';
import { Conflit, controler, Refus, type Fiche, type Joint } from './operations.ts';
import { Souci, type Origine, type Pont } from './pont.ts';

export interface Version { jeton: string; date: number; appareil: string }
/** Une fiche ouverte : son texte, ses fichiers, et ses versions d'avant s'il y en a. */
export interface Lue { entree: Entree; texte: string; guide: string; version: string; images: Joint[]; fichiers: Joint[]; secours: Joint[]; date?: number; appareil?: string; avant: Version[] }

export interface Archive {
  coffre?: Coffre;
  charger(cacheDabord?: boolean): Promise<Instantane>;
  lire(e: Entree): Promise<Lue>;
  enregistrer(f: Fiche): Promise<Instantane | null>;
  changerEtat(e: Entree, etat: Etat): Promise<Instantane | null>;
  /** L'image d'une carte ou d'une fiche ouverte, sous une adresse affichable. */
  image(e: Pick<Entree, 'id' | 'categorie' | 'jeton'>, nom: string): string | null;
  adresse(e: Pick<Entree, 'id'>, j: Joint): string;
  origine(e: Pick<Entree, 'id'>, j: Joint): Origine;
}

/** La bibliothèque en clair, telle qu'elle était avant la 0.6. */
export function archiveClaire(pont: Pont, depot: string): Archive {
  let etat: Instantane | null = null;
  const garder = <T extends Instantane | null>(i: T) => { if (i) etat = i; return i; };
  return {
    charger: async (cache) => garder(await charger(pont, depot, cache)),
    async lire(e) {
      const base = `${e.categorie}/${e.id}/`, n = etat?.arbre.get(`${base}README.md`);
      if (!n) throw new Souci('introuvable', t.fiche.texteFicheIntrouvable);
      const texte = await pont.texte(n.sha, depot);
      const joints = (d: string): Joint[] => [...etat!.arbre].filter(([c]) => c.startsWith(`${base}${d}/`)).map(([c, x]) => ({ nom: c.slice(base.length + d.length + 1), taille: x.taille, sha: x.sha }));
      return { entree: e, texte, guide: decouper(texte).guide, version: n.sha, images: joints('images'), fichiers: joints('fichiers'), secours: [], avant: [] };
    },
    enregistrer: async (f) => garder(await claire.enregistrer(pont, depot, f)),
    changerEtat: async (e, x) => garder(await claire.changerEtat(pont, depot, e, x)),
    image(e, nom) { const n = etat?.arbre.get(`${e.categorie}/${e.id}/images/${nom}`); return n ? pont.urlImage(n.sha, nom) : null; },
    adresse: (_, j) => (j.base64 ? `data:image/${j.nom.endsWith('.avif') ? 'avif' : 'webp'};base64,${j.base64}` : pont.urlImage(j.sha!, j.nom)),
    origine: (_, j) => ({ type: 'blob', sha: j.sha! }),
  };
}

// ---- L'archive chiffrée ----

export interface Appareil { id: string; nom: string; ajoute: number; secours: boolean }
interface Carte { id: string; rayon: string; jeton: string; date: number; infos: Record<string, unknown> }
export interface Retiree { carte: Entree; date: number }
export interface Garde { versions: number; jours: number }
export interface Chiffree {
  revision: string; numero: number; moi: string; appareils: Appareil[]; corbeille: Retiree[];
  /** Le lieu présente un état plus ancien que celui déjà vu ici : numéro connu, numéro reçu. */
  recul: [number, number] | null;
  petits: Record<string, unknown>;
  garde: Garde;
}
type SourcePiece = { garder: { nom: string; jeton?: string } } | { base64: string } | { fichier: string };
export type Changement =
  | { type: 'fiche'; id: string; rayon: string; base: string | null; infos: object; texte: string; pieces: { nom: string; source: SourcePiece }[] }
  | { type: 'deplacer'; id: string; rayon: string }
  | { type: 'retirer'; id: string; base?: string }
  | { type: 'remettre'; jeton: string; id?: string; rayon?: string }
  | { type: 'oublier'; jeton: string }
  | { type: 'rayon'; rayon: string; valeur: InfosCategorie | null }
  | { type: 'petit'; cle: string; valeur: unknown };
interface Reponse {
  revision: string; numero: number; date: number; hors_ligne: boolean; recul: [number, number] | null; moi: string; appareils: Appareil[];
  complet: boolean; fiches: Carte[]; parties: string[]; corbeille: { carte: Carte; date: number }[]; rayons: Record<string, InfosCategorie>; petits: Record<string, unknown>;
}

const VIDE = { titre: '', resume: '', etiquettes: [], etat: 'actif', source: { type: 'aucune' }, partage: 'prive', voir_aussi: [], images: [], fichiers: [], liens: [], manques: [] } as const;
const objet = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const LISTES: Record<string, (x: unknown) => boolean> = { images: (x) => objet(x) && typeof x.nom === 'string', fichiers: (x) => objet(x) && typeof x.nom === 'string' };
/** Un autre outil a pu écrire cette carte : ce qui n'a pas la forme attendue est ignoré, plutôt que de casser toute la liste. */
function entreeDe(c: Carte): Entree {
  const e: Record<string, unknown> = { ...c.infos };
  for (const [k, v] of Object.entries(VIDE)) {
    const x = e[k];
    if (Array.isArray(v)) e[k] = Array.isArray(x) ? x.filter(LISTES[k] ?? ((y) => typeof y === 'string')) : v;
    else if (typeof v === 'string' ? typeof x !== 'string' : !objet(x) || typeof x.type !== 'string') e[k] = v;
  }
  return { ...e, titre: e.titre || c.id, id: c.id, categorie: c.rayon, jeton: c.jeton } as unknown as Entree;
}
/** Ce qu'une carte montre et ce que la recherche lit, rien d'autre : le reste se relit dans la fiche. */
export function infosDe(e: Entree): Record<string, unknown> {
  const { id: _i, categorie: _c, jeton: _j, fichiers: _f, partage: _p, licence: _l, verifie_le: _v, images, ...reste } = e;
  const couverture = images.find((i) => i.nom.startsWith('00-'));
  return Object.fromEntries(Object.entries({ ...reste, ...(couverture ? { images: [{ nom: couverture.nom, legende: '' }] } : {}) })
    .filter(([k, v]) => !(Array.isArray(v) && !v.length) && !(k === 'etat' && v === 'actif') && v !== ''));
}
export function changementDe(f: Fiche, e: Entree, texte: string): Changement {
  const piece = (dossier: string) => (j: Joint) => ({ nom: `${dossier}/${j.nom}`, source: (j.deja ? { garder: j.deja } : j.chemin ? { fichier: j.chemin } : { base64: j.base64! }) as SourcePiece });
  return { type: 'fiche', id: f.id, rayon: f.categorie, base: f.depart?.sha ?? null, infos: infosDe(e), texte, pieces: [...f.images.map(piece('images')), ...f.fichiers.map(piece('fichiers')), ...f.secours?.map(piece('secours')) ?? []] };
}

/** Ce que l'archive chiffrée sait faire de plus. Chaque demande rend le nouvel état. */
export interface Coffre {
  publier(l: Changement[], suivi?: string): Promise<Instantane>;
  demander(nom: string, donnees?: object): Promise<Instantane>;
  /** Une version d'avant, ou une fiche de la corbeille. */
  version(id: string, jeton: string, rayon: string): Promise<Lue>;
  revenir(e: Entree, v: Lue): Promise<Instantane>;
  /** Remplace, d'un seul coup, un rayon et tout ce qu'il contient. */
  deplacerRayon(de: string, vers: string, infos: InfosCategorie | null): Promise<Instantane>;
}

export function archiveChiffree(pont: Pont): Archive & { coffre: Coffre } {
  let cartes = new Map<string, Entree>(), revision = '', etat: Instantane | null = null;

  function poser(r: Reponse): Instantane {
    const change = r.complet || r.fiches.length > 0 || r.parties.length > 0;
    if (r.complet) cartes = new Map();
    for (const id of r.parties) cartes.delete(id);
    for (const c of r.fiches) cartes.set(c.id, entreeDe(c));
    revision = r.revision;
    const memesRayons = etat && JSON.stringify(etat.catalogue.categories) === JSON.stringify(r.rayons);
    let catalogue = etat?.catalogue;
    if (!catalogue || change || !memesRayons) {
      const c = { entrees: [...cartes.values()], categories: r.rayons }, rang = new Map(listeCategories(c).map((x, i) => [x, i]));
      catalogue = { version: 1, parcours: [], categories: r.rayons, entrees: c.entrees.sort((a, b) => rang.get(a.categorie)! - rang.get(b.categorie)! || parTitre(a, b)) };
    }
    const garde = r.petits['reglages/historique'] as Garde | undefined;
    etat = { arbre: new Map(), catalogue, horsLigne: r.hors_ligne, date: r.date, illisibles: [],
      chiffree: { revision, numero: r.numero, moi: r.moi, appareils: r.appareils, recul: r.recul, petits: r.petits, garde: garde ?? { versions: 20, jours: 30 },
        corbeille: r.corbeille.map((x) => ({ carte: entreeDe(x.carte), date: x.date })).sort((a, b) => b.date - a.date) } };
    return etat;
  }
  async function demander(nom: string, donnees: object = {}): Promise<Instantane> {
    const connu = revision, r = await pont.moteur(nom, { ...donnees, connu }) as Reponse;
    // Une autre réponse est passée devant : ces différences partent d'un état qu'on n'a plus.
    if (!r.complet && revision !== connu) return poser(await pont.moteur('charger', { cache: true, connu: '' }) as Reponse);
    return poser(r);
  }
  const publier = (l: Changement[], suivi = 'publication') => demander('publier', { changements: l, suivi });
  const catalogue = () => etat!.catalogue;
  const retirees = () => etat!.chiffree!.corbeille.map((x) => x.carte.id);

  async function version(id: string, jeton: string, rayon: string): Promise<Lue> {
    const f = await pont.moteur('fiche', { id, jeton }) as { texte: string; date: number; appareil: string; pieces: { nom: string; taille: number }[]; avant: Version[] };
    const r = lireFiche(rayon, id, f.texte, f.pieces.map((p) => ({ chemin: p.nom, taille: p.taille })), { sansLimite: true });
    const joints = (d: string): Joint[] => f.pieces.filter((p) => p.nom.startsWith(`${d}/`)).map((p) => ({ nom: p.nom.slice(d.length + 1), taille: p.taille, deja: { jeton, nom: p.nom } }));
    if (!r.entree) throw new Souci('autre', r.problemes[0]?.message ?? t.rattraper.pageIllisible);
    return { entree: { ...r.entree, jeton }, texte: f.texte, guide: r.guide, version: jeton, images: joints('images'), fichiers: joints('fichiers'), secours: joints('secours'), date: f.date, appareil: f.appareil, avant: f.avant };
  }
  const lire = (e: Entree) => version(e.id, e.jeton!, e.categorie);

  async function enregistrer(f: Fiche): Promise<Instantane> {
    const n = f.nouvelleCategorie && !listeCategories(catalogue()).includes(f.categorie) ? f.nouvelleCategorie : null;
    const c = controler(f, catalogue(), { retirees: retirees() }), erreurs = c.problemes.filter((p) => p.niveau === 'erreur');
    if (erreurs.length || !c.entree) throw new Refus(erreurs);
    try { return await publier([...(n ? [{ type: 'rayon', rayon: f.categorie, valeur: { nom: n.nom.trim(), phrase: n.phrase.trim().replace(/\.$/, '') } } as const] : []), changementDe(f, c.entree, c.texte)]); }
    catch (x) {
      if (!(x && typeof x === 'object' && 'code' in x && x.code === 'ficheModifiee')) throw x;
      await demander('charger');
      const e = cartes.get(f.id);
      if (!e) throw new Souci('introuvable', t.operations.ficheEteSupprimeeOuDeplacee);
      const l = await lire(e);
      throw new Conflit(l.texte, l.version);
    }
  }
  /** La même fiche, prête à être publiée avec un autre en-tête ou un autre texte. */
  const reprise = (l: Lue, e: Entree, texte = l.texte): Fiche => { const { donnees, guide } = decouper(texte); return { id: e.id, categorie: e.categorie, entete: donnees as unknown as Entete, guide, images: l.images, fichiers: l.fichiers, secours: l.secours, depart: { categorie: e.categorie, sha: e.jeton! } }; };

  return {
    charger: (cache) => demander('charger', { cache: !!cache }),
    lire, enregistrer,
    async changerEtat(e, x) { const l = await lire(e), { donnees, guide } = decouper(l.texte); return enregistrer(reprise(l, e, composer({ ...donnees, etat: x } as Partial<Entete>, guide))); },
    image: (e, nom) => (e.jeton ? pont.urlArchive(e.jeton, e.id, `images/${nom}`) : null),
    adresse: (e, j) => (j.deja ? pont.urlArchive(j.deja.jeton, e.id, j.deja.nom) : `data:image/${j.nom.endsWith('.avif') ? 'avif' : 'webp'};base64,${j.base64}`),
    origine: (e, j) => ({ type: 'archive', id: e.id, jeton: j.deja!.jeton, nom: j.deja!.nom }),
    coffre: {
      publier, demander, version,
      // La version choisie devient la plus récente : celles d'entre deux restent dans l'historique.
      revenir: (e, v) => enregistrer(reprise(v, e)),
      deplacerRayon(de, vers, infos) {
        if (!categorieValide(vers) || (vers !== de && estDans(vers, de))) throw new Souci('saisie', t.rayon.impossible);
        const nom = (c: string) => vers + c.slice(de.length), rayons = catalogue().categories ?? {};
        const l: Changement[] = [];
        for (const [c, v] of Object.entries(rayons)) if (estDans(c, de) && vers !== de) l.push({ type: 'rayon', rayon: c, valeur: null }, { type: 'rayon', rayon: nom(c), valeur: v });
        l.push({ type: 'rayon', rayon: vers, valeur: infos });
        if (vers !== de) for (const e of cartes.values()) if (estDans(e.categorie, de)) l.push({ type: 'deplacer', id: e.id, rayon: nom(e.categorie) });
        return publier(l);
      },
    },
  };
}
