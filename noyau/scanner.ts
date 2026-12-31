import { closeSync, openSync, readdirSync, readSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { examiner, INTERDITS, type Examen } from './examiner.ts';
import { t } from './textes.ts';

/** Contrôle un dossier ou un fichier avant de le joindre à une fiche. */
export async function scanner(chemin: string, nom = ''): Promise<Examen> {
  if (!statSync(chemin).isDirectory()) {
    const f = openSync(chemin, 'r');
    try { return await examiner(nom || chemin, { taille: statSync(chemin).size, lire: async (a, b) => { const o = Buffer.alloc(b - a); return o.subarray(0, readSync(f, o, 0, b - a, a)); } }); } finally { closeSync(f); }
  }
  const tout: Examen = { problemes: [], partiel: false };
  for (const e of readdirSync(chemin, { withFileTypes: true })) {
    const n = nom ? `${nom}/${e.name}` : e.name, interdit = e.isDirectory() && INTERDITS.find(([r]) => r.test(`${n}/`));
    if (interdit) { tout.problemes.push({ niveau: 'erreur', chemin: n, message: t.scanner.aRetirer(interdit[1]) }); continue; }
    const r = await scanner(join(chemin, e.name), n); tout.problemes.push(...r.problemes); tout.partiel ||= r.partiel;
  }
  return tout;
}
