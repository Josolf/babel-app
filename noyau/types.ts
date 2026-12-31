export interface InfosCategorie { nom: string; phrase: string }

/**
 * Les rayons proposés d'office. Babel garde tout ce qui est utile : cette liste donne des idées, elle ne limite rien.
 * Tout autre rayon se crée en ajoutant un dossier : voir categories.ts.
 */
export const CATEGORIES: Record<string, InfosCategorie> = {
  'procedures': { nom: 'Procédures', phrase: 'Marches à suivre, étape par étape' },
  'tutoriels': { nom: 'Tutoriels', phrase: 'De quoi apprendre : les miens, et ceux trouvés en ligne' },
  'logiciels': { nom: 'Logiciels', phrase: "Programmes et applications faits par d'autres" },
  'sites': { nom: 'Sites', phrase: 'Sites et services en ligne à retrouver' },
  'mes-outils': { nom: 'Mes outils', phrase: 'Ce que j’ai créé' },
  'modeles-3d': { nom: 'Modèles 3D', phrase: 'Objets à imprimer, avec leurs fichiers et leurs réglages' },
  'listes': { nom: 'Listes', phrase: 'Mots, références, choses à voir ou à essayer' },
  'notes': { nom: 'Notes', phrase: 'Idées, mémos et choses apprises' },
  'ressources': { nom: 'Ressources', phrase: 'Images, sons, polices, documents à réutiliser' },
  'configurations': { nom: 'Configurations', phrase: 'Réglages exportés et profils' },
  'scripts': { nom: 'Scripts', phrase: 'Petits scripts autonomes' },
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
}

export interface Parcours {
  id: string;
  titre: string;
  resume: string;
  etiquettes?: string[];
  etapes: { titre: string; fiches: string[] }[];
}

/** Une fiche telle qu'on la montre, la range et la cherche. Un parcours en est une, avec des étapes. */
export interface Vue extends Entree { etapes?: Parcours['etapes'] }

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
export const EXTENSIONS_IMAGE = /\.(webp|png|jpe?g|gif)$/i;
export const ID_VALIDE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
