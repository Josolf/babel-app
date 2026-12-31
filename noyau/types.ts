import { t } from './textes.ts';
export interface InfosCategorie { nom: string; phrase: string }

/**
 * Les rayons proposés d'office. Babel garde tout ce qui est utile : cette liste donne des idées, elle ne limite rien.
 * Tout autre rayon se crée en ajoutant un dossier : voir categories.ts.
 */
export const CATEGORIES: Record<string, InfosCategorie> = {
  'procedures': { nom: t.rayons.procedures, phrase: t.rayons.marchesSuivreEtapeParEtape },
  'tutoriels': { nom: t.rayons.tutoriels, phrase: t.rayons.quoiApprendreMiensCeuxTrouves },
  'logiciels': { nom: t.rayons.logiciels, phrase: t.rayons.programmesApplicationsFaitsParAutres },
  'sites': { nom: t.rayons.sites, phrase: t.rayons.sitesServicesLigneRetrouver },
  'mes-outils': { nom: t.rayons.mesOutils, phrase: t.rayons.queAiCree },
  'modeles-3d': { nom: t.rayons.modeles3d, phrase: t.rayons.objetsImprimerAvecLeursFichiers },
  'listes': { nom: t.rayons.listes, phrase: t.rayons.motsReferencesChosesVoirOu },
  'notes': { nom: t.rayons.notes, phrase: t.rayons.ideesMemosChosesApprises },
  'ressources': { nom: t.rayons.ressources, phrase: t.rayons.imagesSonsPolicesDocumentsReutiliser },
  'configurations': { nom: t.rayons.configurations, phrase: t.rayons.reglagesExportesProfils },
  'scripts': { nom: t.rayons.scripts, phrase: t.rayons.petitsScriptsAutonomes },
};

export type Categorie = string;

export type Etat = 'actif' | 'en-pause' | 'archive';

/** Un fichier trop gros pour git, rangé dans une Release de Babel. */
export interface FichierRelease { nom: string; release: string; taille: number; sha256: string }

export type Source =
  | { type: 'github'; depot: string; copie_secours?: boolean }
  | { type: 'winget'; id: string; lien?: string; depot?: string }
  | { type: 'lien'; url: string; depot?: string }
  | { type: 'fichiers'; fichiers?: FichierRelease[] }
  | { type: 'aucune' };

/** Le dépôt GitHub dont le README sert de guide, s'il y en a un. */
export const depotDe = (s: Source): string | null => ('depot' in s && s.depot) || null;

/** Les étapes d'une fiche à cocher, chacune menant à d'autres fiches. */
export interface Etape { titre: string; fiches: string[] }

export interface Entete {
  titre: string;
  resume: string;
  etiquettes: string[];
  etat: Etat;
  source: Source;
  partage: 'prive' | 'partageable';
  licence?: string;
  ajoute_le?: string;
  verifie_le?: string;
  voir_aussi: string[];
  /** Décor montré tant que la fiche n'a pas d'image ; choisi d'après le sujet s'il est absent. */
  salle?: string;
  etapes?: Etape[];
}

export interface Image { nom: string; legende: string }
export interface PetitFichier { nom: string; taille: number }

export interface Entree extends Entete {
  id: string;
  categorie: Categorie;
  images: Image[];
  fichiers: PetitFichier[];
  /** Fiches vers lesquelles le guide mène. */
  liens: string[];
  /** Ce qui manque pour que la fiche soit complète ; vide si elle l'est. */
  manques: string[];
  /** Sa version, dans une archive chiffrée. */
  jeton?: string;
}

export interface Parcours {
  id: string;
  titre: string;
  resume: string;
  etiquettes?: string[];
  etapes: Etape[];
}

/** Une fiche telle qu'on la montre, la range et la cherche. Dans une bibliothèque en clair, un parcours a sa propre page. */
export interface Vue extends Entree { parcours?: true }

export interface Catalogue {
  version: 1; entrees: Entree[]; parcours: Parcours[];
  /** Noms des catégories ajoutées, lus dans categories.yaml. */
  categories?: Record<string, InfosCategorie>;
  /** Empreinte git de chaque fiche et parcours au moment du calcul : montre ce qui a changé depuis. */
  empreintes?: Record<string, string>;
}

export interface Probleme {
  niveau: 'erreur' | 'attention';
  chemin: string;
  message: string;
  ligne?: number;
}

/** Un fichier du dépôt, sans son contenu. */
export interface Element { chemin: string; taille: number }

export const LIMITE_PETIT_FICHIER = 5 * 1024 * 1024;
export const EXTENSIONS_IMAGE = /\.(avif|webp|png|jpe?g|gif)$/i;
export const ID_VALIDE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
