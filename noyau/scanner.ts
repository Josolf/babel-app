import { t } from './textes.ts';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { inflateRawSync } from 'node:zlib';
import { chercherSecrets } from './secrets.ts';
import type { Probleme } from './types.ts';

/** Fichiers et dossiers qui n'ont rien à faire dans un partage. */
const INTERDITS: [RegExp, string][] = [
  [/(^|\/)\.env(\.(?!example|exemple|sample)[^/]*)?$/i, t.scanner.fichierReglagesSecrets],
  [/\.(key|pem|pfx|p12|jks|keystore|ppk)$/i, t.scanner.cleOuCertificat],
  [/(^|\/)(id_(rsa|ed25519|ecdsa)|adbkey)$/i, t.scanner.clePersonnelle],
  [/(^|\/)(\.git|node_modules|\.venv|venv|__pycache__|\.pytest_cache)\//i, t.scanner.dossierTravailInutileIci],
];

/** Fichiers contenus dans une archive ZIP (ou un 3MF, un APK, un DOCX : même format). */
export function lireZip(octets: Buffer): { nom: string; octets: Buffer }[] {
  const fin = octets.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6]));
  if (fin < 0) throw new Error(t.scanner.archiveIllisible);
  const sortie: { nom: string; octets: Buffer }[] = [];
  let p = octets.readUInt32LE(fin + 16);
  for (let i = octets.readUInt16LE(fin + 10); i > 0; i--) {
    if (octets.readUInt32LE(p) !== 0x02014b50) throw new Error(t.scanner.archiveIllisible);
    const methode = octets.readUInt16LE(p + 10), taille = octets.readUInt32LE(p + 20);
    const n = octets.readUInt16LE(p + 28), nom = octets.toString('utf8', p + 46, p + 46 + n).replace(/\\/g, '/');
    const local = octets.readUInt32LE(p + 42), debut = local + 30 + octets.readUInt16LE(local + 26) + octets.readUInt16LE(local + 28);
    const brut = octets.subarray(debut, debut + taille);
    if (!nom.endsWith('/')) sortie.push({ nom, octets: methode === 8 ? inflateRawSync(brut) : brut });
    p += 46 + n + octets.readUInt16LE(p + 30) + octets.readUInt16LE(p + 32);
  }
  return sortie;
}

const CHEMIN = /[A-Z]:[\\/]+Users[\\/]+(?!Public\b|Default\b|runneradmin\b)[A-Za-z0-9._-]{2,}/i;

export function scannerFichier(chemin: string, octets: Buffer): Probleme[] {
  const problemes: Probleme[] = INTERDITS.filter(([r]) => r.test(chemin)).map(([, quoi]) => ({ niveau: 'erreur', chemin, message: t.scanner.aRetirer(quoi) }));
  if (octets.length > 4 && octets.readUInt32LE(0) === 0x04034b50) {
    try { for (const f of lireZip(octets)) problemes.push(...scannerFichier(`${chemin}!/${f.nom}`, f.octets)); }
    catch { problemes.push({ niveau: 'attention', chemin, message: t.scanner.archiveIllisibleControlerMain }); }
  } else if (octets.subarray(0, 8000).includes(0)) {
    // Fichier binaire : seuls les chemins personnels y ont un sens.
    if (CHEMIN.test(octets.toString('latin1')) || CHEMIN.test(octets.toString('utf16le'))) problemes.push({ niveau: 'attention', chemin, message: t.scanner.cheminContenantNomCompteDans });
  } else problemes.push(...chercherSecrets(chemin, octets.toString('utf8')));
  return problemes;
}

/** Contrôle un dossier ou un fichier avant de le joindre à une fiche. */
export function scanner(chemin: string, nom = ''): Probleme[] {
  if (!statSync(chemin).isDirectory()) return scannerFichier(nom || chemin, readFileSync(chemin));
  return readdirSync(chemin, { withFileTypes: true }).flatMap((e) => {
    const n = nom ? `${nom}/${e.name}` : e.name, interdit = e.isDirectory() && INTERDITS.find(([r]) => r.test(`${n}/`));
    if (interdit) return [{ niveau: 'erreur', chemin: n, message: t.scanner.aRetirer(interdit[1]) } satisfies Probleme];
    return scanner(join(chemin, e.name), n);
  });
}
