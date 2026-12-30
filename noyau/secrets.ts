import type { Probleme } from './types.ts';

const SECRETS: [RegExp, string][] = [
  [/\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{40,})/, 'jeton GitHub'],
  [/-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY(?: BLOCK)?-----/, 'clé privée'],
  [/\b(?:AKIA|ASIA)[0-9A-Z]{16}\b/, 'clé AWS'],
  [/\bAIza[0-9A-Za-z_-]{35}\b/, 'clé Google'],
  [/\bxox[abprs]-[0-9A-Za-z-]{10,}/, 'jeton Slack'],
  [/\bsk-(?:ant-|proj-)?[A-Za-z0-9_-]{24,}/, "clé d'API"],
  [/\b[MNO][A-Za-z\d_-]{23,27}\.[A-Za-z\d_-]{6}\.[A-Za-z\d_-]{27,}/, 'jeton Discord'],
  [/discord(?:app)?\.com\/api\/webhooks\/\d+\/[A-Za-z0-9_-]{20,}/, 'webhook Discord'],
  [/\b\d{8,10}:AA[A-Za-z0-9_-]{32,}/, 'jeton Telegram'],
  [/\btskey-[a-z]+-[A-Za-z0-9-]{10,}/, 'clé Tailscale'],
  [/\beyJ[A-Za-z0-9_-]{10,}\.eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/, 'jeton de session (JWT)'],
  [/\b[a-z][a-z0-9+.-]*:\/\/[^\s/:@<>{}$]+:[^\s/:@<>{}$]{3,}@/i, 'mot de passe dans une adresse'],
];

/** « mot de passe : valeur », sauf si la valeur est un repère ou du code. */
const AFFECTATION = /(?:mot[ _-]de[ _-]passe|password|passwd|pwd|secret|api[_-]?key|token|jeton)["']?\s*[:=]\s*(["']?)([^\s"'`,;]{6,})\1/i;
const REPERE = /^(?:<|\$|%|\{|\[|\(|\*{3}|x{3}|\.{3}|env\b|process\.|os\.|config|self\.|this\.|[A-Za-z_.]+\(|string\b|undefined|null|true|false|exemple|example|changeme|a-remplacer|votre|your)/i;

const PERSO: [RegExp, string][] = [
  [/\b[A-Za-z0-9._%+-]+@(?!users\.noreply\.github\.com|noreply\.|example\.)[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.(?!png\b|jpe?g\b|webp\b|gif\b|svg\b)[A-Za-z]{2,}\b/, 'adresse mail'],
  [/\b(?:192\.168|10\.\d{1,3}|172\.(?:1[6-9]|2\d|3[01])|100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7]))\.\d{1,3}\.\d{1,3}\b(?!\/)/, 'adresse IP privée'],
  [/\b(?:[0-9A-F]{2}[:-]){5}[0-9A-F]{2}\b/i, 'adresse MAC'],
  [/[A-Z]:[\\/]+Users[\\/]+(?!<|%|\$|\{|Public\b|Default\b|vous\b|nom\b)[^\\/\s"'<>]+/i, 'chemin contenant un nom de compte'],
];

/** Cherche secrets (bloquants) et données personnelles (avertissement). La valeur trouvée n'est jamais répétée. */
export function chercherSecrets(chemin: string, texte: string): Probleme[] {
  const problemes: Probleme[] = [];
  texte.split('\n').forEach((l, i) => {
    const ligne = i + 1;
    let secret = SECRETS.find(([r]) => r.test(l))?.[1];
    if (!secret) {
      const m = AFFECTATION.exec(l);
      if (m && !REPERE.test(m[2]!) && (m[1] || /\d/.test(m[2]!))) secret = 'mot de passe ou jeton';
    }
    if (secret) problemes.push({ niveau: 'erreur', chemin, ligne, message: `${secret} : à retirer, et à révoquer s'il a déjà été envoyé` });
    for (const [r, nom] of PERSO) if (r.test(l)) problemes.push({ niveau: 'attention', chemin, ligne, message: `${nom} : à remplacer par un repère, par exemple <IP_DU_SERVEUR>` });
  });
  return problemes;
}
