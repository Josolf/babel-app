import { fr } from './textes/fr.ts';

/** Chaque langue a son fichier, dans textes/, avec exactement les mêmes entrées : un texte oublié empêche la compilation. */
export type Textes = typeof fr;
export const t: Textes = fr;
/** Pour les nombres, les dates et l'ordre alphabétique. */
export const langue = 'fr';
