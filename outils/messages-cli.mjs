// Les messages d'erreur du moteur, pris dans noyau/textes, pour l'outil en ligne de commande : node outils/messages-cli.mjs
import { writeFileSync } from 'node:fs';
import { t } from '../noyau/textes.ts';

export const messages = () => `${JSON.stringify(Object.fromEntries(Object.entries(t.natif).map(([c, v]) => [c, typeof v === 'function' ? v('{}') : v])), null, 1)}\n`;
if (process.argv[1] === import.meta.filename) writeFileSync(new URL('../cli/src/messages.json', import.meta.url), messages());
