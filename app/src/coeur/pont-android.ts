import { t } from '../../../noyau/textes.ts';
import { depuisBase64 } from './images.ts';
import { Souci, type Avancement, type Pont } from './pont.ts';

interface Android { appeler(id: number, nom: string, donnees: string): void }
type Retour = { bon: unknown } | { genre: string; code: string; valeur?: string };

/** Le téléphone lit, télécharge et modifie les fiches. Installer, partager, recopier une ancienne bibliothèque et faire une copie de secours restent sur le PC. */
export function creerPontAndroid(android: Android): Pont {
  const attentes = new Map<number, { ok: (v: any) => void; non: (e: unknown) => void }>(), suiveurs = new Set<(a: Avancement) => void>();
  let n = 0;
  (window as any).__babel = {
    rendre(id: number, r: Retour) { const a = attentes.get(id); attentes.delete(id); if ('genre' in r) a?.non(r); else a?.ok(r.bon); },
    avancer(a: Avancement) { for (const f of suiveurs) f(a); },
  };
  const demander = <T>(nom: string, d: object = {}) => new Promise<T>((ok, non) => { const id = ++n; attentes.set(id, { ok, non }); android.appeler(id, nom, JSON.stringify(d)); });
  const surPc = () => Promise.reject(new Souci('autre', t.pont.actionSeFaitDepuisApp));
  return {
    telephone: true,
    api: (methode, chemin, corps, cacheDabord) => demander('api', { methode, chemin, ...(corps ? { corps } : {}), cacheDabord: !!cacheDabord }),
    texte: (sha, depot) => demander('texte', { sha, ...(depot ? { depot } : {}) }),
    connexion: () => demander('connexion'),
    connecter: (jeton, depot) => demander('connecter', { jeton: jeton ?? '', depot: depot ?? '' }),
    deconnecter: (garder) => demander('deconnecter', { garder: !!garder }),
    telecharger: (d) => demander('telecharger', d),
    annuler: (id) => demander('annuler', { id }),
    montrer: (chemin) => demander('montrer', { chemin }),
    ouvrir: (url) => demander('ouvrir', { url }),
    cacheTaille: () => demander('cacheTaille'),
    cacheVider: () => demander('cacheVider'),
    acces: () => demander('acces'),
    majChercher: () => demander('majChercher'),
    majTelecharger: () => demander('majTelecharger'),
    majInstaller: () => demander('majInstaller'),
    choisirFichiers: () => demander('choisirFichiers'),
    lireChoisi: (chemin) => demander('lireChoisi', { chemin }),
    lireMorceau: async (chemin, debut, fin) => depuisBase64(await demander<string>('lireMorceau', { chemin, debut, fin })),
    envoyer: (d) => demander('envoyer', d),
    brouillons: () => demander('brouillons'),
    brouillonEcrire: (id, contenu) => demander('brouillonEcrire', { id, contenu: contenu as object }),
    brouillonSupprimer: (id) => demander('brouillonSupprimer', { id }),
    copier: surPc, exporter: surPc, pdf: surPc, wingetInstalles: surPc, wingetInstaller: surPc,
    creerDepot: (nom, publique) => demander('creerDepot', { nom, public: publique, description: t.pont.descriptionArchive }),
    urlImage: (sha, nom, depot) => `/blob/${depot ? `${depot}/` : ''}${sha}.${nom.split('.').pop()!.toLowerCase()}`,
    moteur: (nom, donnees) => demander('moteur', { nom, donnees: donnees ?? {} }),
    recuperer: surPc, exporterClair: surPc,
    urlArchive: (jeton, id, nom) => `/a/${[jeton, id, ...nom.split('/')].map(encodeURIComponent).join('/')}`,
    changerDepot: (depot) => demander('changerDepot', { depot }),
    suivre: (f) => { suiveurs.add(f); return () => { suiveurs.delete(f); }; },
  };
}
