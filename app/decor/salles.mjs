import { CATEGORIES } from './salles-categories.mjs';
import { THEMES } from './salles-themes.mjs';
import { THEMES2 } from './salles-themes2.mjs';
import { THEMES3 } from './salles-themes3.mjs';
/** Toutes les salles, par nom. */
export const SALLES = { ...CATEGORIES, ...THEMES, ...THEMES2, ...THEMES3 };
