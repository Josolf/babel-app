import { t } from './textes.ts';
import type { Probleme } from './types.ts';

const SECRETS: [RegExp, string][] = [
  [/\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{40,})/, t.secrets.jetonGithub],
  [/-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY(?: BLOCK)?-----/, t.secrets.clePrivee],
  [/\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/, t.secrets.cleAws],
  [/\bAIza[0-9A-Za-z_-]{35}\b/, t.secrets.cleGoogle],
  [/\bxox[abprs]-[0-9A-Za-z-]{10,}/, t.secrets.jetonSlack],
  [/\bsk-(?:ant-|proj-)?[A-Za-z0-9_-]{24,}/, t.secrets.cleApi],
  [/\b[MNO][A-Za-z\d_-]{23,27}\.[A-Za-z\d_-]{6}\.[A-Za-z\d_-]{27,}/, t.secrets.jetonDiscord],
  [/discord(?:app)?\.com\/api\/webhooks\/\d+\/[A-Za-z0-9_-]{20,}/, t.secrets.webhookDiscord],
  [/\b\d{8,10}:AA[A-Za-z0-9_-]{32,}/, t.secrets.jetonTelegram],
  [/\btskey-[a-z]+-[A-Za-z0-9-]{10,}/, t.secrets.cleTailscale],
  [/\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/, t.secrets.jetonSessionJwt],
  [/\b[a-z][a-z0-9+.-]*:\/\/[^\s/:@<>{}$]+:[^\s/:@<>{}$]{3,}@/i, t.secrets.motPasseDansAdresse],
];

/** « mot de passe : valeur », sauf si la valeur est un repère ou du code. */
const AFFECTATION = /(?:mot[ _-]de[ _-]passe|password|passwd|pwd|secret|api[_-]?key|token|jeton)["']?\s*[:=]\s*(["']?)([^\s"'`,;]{6,})\1/i;
const REPERE = /^(?:<|\$|%|\{|\[|\(|\*{3}|x{3}|\.{3}|env\b|process\.|os\.|config|self\.|this\.|t\.\w+\.\w+|[A-Za-z_.]+\(|string\b|undefined|null|true|false|exemple|example|changeme|a-remplacer|votre|your)/i;

const PERSO: [RegExp, string][] = [
  [/\b[A-Za-z0-9._%+-]+@(?!users\.noreply\.github\.com|noreply\.|example\.)[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.(?!png\b|jpe?g\b|avif\b|webp\b|gif\b|svg\b)[A-Za-z]{2,}\b/, t.secrets.adresseMail],
  [/\b(?:192\.168|10\.\d{1,3}|172\.(?:1[6-9]|2\d|3[01])|100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7]))\.\d{1,3}\.\d{1,3}\b(?!\/)/, t.secrets.adresseIpPrivee],
  [/\b(?:[0-9A-F]{2}[:-]){5}[0-9A-F]{2}\b/i, t.secrets.adresseMac],
  [/[A-Z]:[\\/]+Users[\\/]+(?!<|%|\$|\{|Public\b|Default\b|vous\b|nom\b)[^\\/\s"'<>]+/i, t.secrets.cheminContenantNomCompte],
];

/** Cherche secrets (bloquants) et données personnelles (avertissement). La valeur trouvée n'est jamais répétée. */
export function chercherSecrets(chemin: string, texte: string): Probleme[] {
  const problemes: Probleme[] = [];
  texte.split('\n').forEach((l, i) => {
    const ligne = i + 1;
    let secret = SECRETS.find(([r]) => r.test(l))?.[1];
    if (!secret) {
      const m = AFFECTATION.exec(l);
      if (m && !REPERE.test(m[2]!) && (m[1] || /\d/.test(m[2]!))) secret = t.secrets.motPasseOuJeton;
    }
    if (secret) problemes.push({ niveau: 'erreur', chemin, ligne, message: t.secrets.retirerRevoquerIlDejaEte(secret) });
    for (const [r, nom] of PERSO) if (r.test(l)) problemes.push({ niveau: 'attention', chemin, ligne, message: t.secrets.remplacerParRepereParExemple(nom) });
  });
  return problemes;
}
