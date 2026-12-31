import { langue, t } from '../../../noyau/textes.ts';
import type { Entree } from '../../../noyau/types.ts';
import { infosCategorie } from '../../../noyau/categories.ts';
import { depotDe } from '../../../noyau/types.ts';
import { chercherSecrets } from '../../../noyau/secrets.ts';
import type { Probleme } from '../../../noyau/types.ts';
import type { Archive, Lue } from './archive.ts';
import { publier, type Changements, type Instantane } from './depot.ts';
import { decouper } from '../../../noyau/fiche.ts';
import type { Entete } from '../../../noyau/types.ts';
import { cheminDans, imagesDuReadme, type Readme } from './distant.ts';
import { compatible, versBase64 } from './images.ts';
import { demander, Souci, type Origine, type Pont, type PontApi } from './pont.ts';
import { dernierRelease, garantirRelease, releaseParNom, type Release } from './releases.ts';

export interface FichierAPartager { nom: string; taille: number; origine: Origine; sha256?: string }
export interface Partagee { id: string; titre: string; resume: string; categorie: Entree['categorie'] }

/** Tous les fichiers qu'une fiche propose, avec de quoi les télécharger. */
export async function fichiersDe(pont: PontApi, depot: string, archive: Archive, { entree: e, fichiers }: Lue): Promise<FichierAPartager[]> {
  const liste: FichierAPartager[] = fichiers.map((f) => ({ nom: f.nom.split('/').pop()!, taille: f.taille, origine: archive.origine(e, f) }));
  if (e.source.type === 'fichiers') {
    for (const tag of new Set(e.source.fichiers?.map((f) => f.release))) {
      const r = await releaseParNom(pont, depot, tag);
      for (const f of e.source.fichiers!.filter((x) => x.release === tag)) {
        const a = r?.assets.find((x) => x.name === f.nom);
        if (a) liste.push({ nom: f.nom, taille: f.taille, sha256: f.sha256, origine: { type: 'release', depot, fichier: a.id } });
      }
    }
  }
  if (e.source.type === 'github') {
    const r: Release | null = await dernierRelease(pont, e.source.depot);
    for (const a of r?.assets ?? []) liste.push({ nom: a.name, taille: a.size, ...(a.digest ? { sha256: a.digest } : {}), origine: { type: 'release', depot: e.source.depot, fichier: a.id } });
  }
  return liste;
}

/** Remplace les adresses d'images d'un README par des copies locales. */
export function reecrireImages(r: Readme, nouvelles: Map<string, string>): string {
  const vers = (src: string) => { const c = cheminDans(r, src); return (c && nouvelles.get(c)) ?? src; };
  return r.texte
    .replace(/(!\[[^\]]*\]\(\s*<?)([^)\s>]+)/g, (_, a: string, src: string) => a + vers(src))
    .replace(/(<img\b[^>]*?\bsrc\s*=\s*["'])([^"'\s>]+)/gi, (_, a: string, src: string) => a + vers(src));
}

/** Ce que la fiche contient de personnel, à relire avant de la rendre publique. */
export const aRelire = (guide: string, readme: Readme | null): Probleme[] => [...chercherSecrets(t.publication.mesNotes, guide), ...(readme ? chercherSecrets(t.publication.readmeDuDepot, readme.texte) : [])];

const PAGE = t.publication.fichesPartageesQueAiTrouve;
function accueil(l: Partagee[]): string {
  return `${PAGE}\n${l.length ? t.publication.outilResumeType(l.map((p) => `| [${p.titre.replace(/\|/g, '\\|')}](${p.id}/README.md) | ${p.resume.replace(/\|/g, '\\|')} | ${infosCategorie(p.categorie).nom} |`).join('\n')) : t.publication.rienPourMoment}\n`;
}
const trier = (l: Partagee[]) => [...l].sort((a, b) => a.titre.localeCompare(b.titre, langue));

export async function listePartagee(pont: PontApi, partage: string): Promise<Partagee[]> {
  try {
    const r = await demander(pont, 'GET', `repos/${partage}/git/trees/main?recursive=1`);
    const n = r.corps.tree.find((x: any) => x.path === 'partage.json');
    return n ? JSON.parse(await pont.texte(n.sha, partage)) : [];
  } catch (e) { if (e instanceof Souci && (e.genre === 'introuvable' || e.genre === 'conflit')) return []; throw e; }
}

const encoder = (s: string) => s.split('/').map(encodeURIComponent).join('/');
export const lienPublic = (partage: string, id: string) => `https://github.com/${partage}/tree/main/${id}`;

/** Le dépôt public, créé s'il le faut. Refuse de continuer s'il n'est pas public : le lien ne marcherait pas. */
async function preparerDepot(pont: Pont, partage: string): Promise<void> {
  let r;
  try { r = await demander(pont, 'GET', `repos/${partage}`); }
  catch (e) {
    if (!(e instanceof Souci) || e.genre !== 'introuvable') throw e;
    try { await pont.creerDepot(partage.split('/')[1]!, true); }
    catch { throw new Souci('depot_absent', t.publication.depotPublicExistePasEncore(partage)); }
    r = await demander(pont, 'GET', `repos/${partage}`);
  }
  if (r.corps.private !== false) throw new Souci('saisie', t.publication.depotPriveLienVersLui(partage));
}

/** Copie une fiche dans le dépôt public et rend son lien. */
export async function partager(pont: Pont, partage: string, e: Entree, d: { guide: string; readme: Readme | null; image: (nom: string) => string | null; fichiers: FichierAPartager[] }, etape: (s: string) => void): Promise<string> {
  etape(t.publication.preparationDepotPublic);
  await preparerDepot(pont, partage);
  const brut = async (url: string) => { const r = await fetch(url); if (!r.ok) throw new Souci('hors_ligne', t.publication.imagePasPuEtreLue); return new Uint8Array(await r.arrayBuffer()); }, octets = async (url: string) => versBase64(await brut(url));
  const images = new Map<string, string>();
  let texte = d.guide;
  for (const i of e.images) { const u = d.image(i.nom); if (!u) continue; const [nom, o] = await compatible(i.nom, await brut(u)); images.set(`images/${nom}`, versBase64(o)); if (nom !== i.nom) texte = texte.split(`(images/${i.nom})`).join(`(images/${nom})`); }
  let suite = '';
  if (d.readme) {
    const noms = new Map<string, string>();
    for (const [k, i] of imagesDuReadme(d.readme).entries()) {
      const nom = `images/readme-${String(k + 1).padStart(2, '0')}.${i.chemin.split('.').pop()!.toLowerCase()}`;
      images.set(nom, await octets(pont.urlImage(i.sha, i.chemin, d.readme.depot)));
      noms.set(i.chemin, nom);
    }
    suite = reecrireImages(d.readme, noms);
  }
  const liens: { nom: string; taille: number; url: string }[] = [];
  const tag = e.id;
  const ancienne = await releaseParNom(pont, partage, tag);
  if (d.fichiers.length) {
    const r = await garantirRelease(pont, partage, tag, e.titre, e.resume);
    for (const a of ancienne?.assets ?? []) await demander(pont, 'DELETE', `repos/${partage}/releases/assets/${a.id}`);
    for (const f of d.fichiers) {
      etape(t.publication.envoiDe(f.nom));
      const x = await pont.copier({ id: `partage-${e.id}`, origine: f.origine, nom: f.nom, release: r.id, partage: true });
      liens.push({ nom: f.nom, taille: x.taille, url: `https://github.com/${partage}/releases/download/${encodeURIComponent(tag)}/${encodeURIComponent(x.nom)}` });
    }
  } else if (ancienne) await demander(pont, 'DELETE', `repos/${partage}/releases/${ancienne.id}`);

  etape(t.publication.publicationPage);
  const s = e.source;
  const obtenir = [
    ...liens.map((l) => `- [${l.nom}](${l.url})`),
    ...(s.type === 'winget' ? [t.publication.avecWingetWingetInstallId(s.id), ...(s.lien ? [t.publication.siteOfficiel(s.lien)] : [])] : []),
    ...(s.type === 'lien' ? [t.publication.siteOfficiel(s.url)] : []),
    ...(depotDe(s) && (s.type !== 'github' || !d.readme) ? [t.publication.projetSurGithub(depotDe(s)!)] : []),
  ];
  const premiere = [...images.keys()].find((n) => n.startsWith('images/00-')), couverture = premiere && !d.readme && !texte.includes(`(${premiere})`) ? `![](${premiere})\n\n` : '';
  // Les liens vers d'autres fiches mèneraient à un dépôt privé : on ne garde que leur texte.
  const guide = texte.replace(/(^|[^!])\[([^\]]+)\]\((?:\.\.\/)[^)]*\)/g, '$1$2').replace(/<!--[\s\S]*?-->/g, '');
  const page = [`# ${e.titre}`, e.resume, ...(obtenir.length ? [t.publication.telecharger, obtenir.join('\n')] : []), couverture.trim(), guide.trim(), suite.trim(), ...(e.licence ? [t.document.licence(e.licence)] : []), t.publication.tousOutilsPartagesReadmeMd].filter(Boolean).join('\n\n') + '\n';
  await publier(pont, partage, `${t.publication.partage} : ${e.titre}`, async ({ arbre, lire }) => {
    const liste = arbre.has('partage.json') ? JSON.parse(await lire('partage.json')) as Partagee[] : [];
    const neuve = trier([...liste.filter((p) => p.id !== e.id), { id: e.id, titre: e.titre, resume: e.resume, categorie: e.categorie }]);
    const changements: Changements = new Map();
    for (const c of arbre.keys()) if (c.startsWith(`${e.id}/`)) changements.set(c, null);
    changements.set(`${e.id}/README.md`, { texte: page });
    for (const [c, base64] of images) changements.set(`${e.id}/${c}`, { base64 });
    changements.set('partage.json', { texte: JSON.stringify(neuve, null, 1) + '\n' });
    changements.set('README.md', { texte: accueil(neuve) });
    return { changements, resultat: null };
  });
  return lienPublic(partage, encoder(e.id));
}

export async function retirer(pont: PontApi, partage: string, id: string): Promise<void> {
  await publier(pont, partage, `${t.publication.retrait} : ${id}`, async ({ arbre, lire }) => {
    const reste = (JSON.parse(await lire('partage.json')) as Partagee[]).filter((p) => p.id !== id);
    const changements: Changements = new Map();
    for (const c of arbre.keys()) if (c.startsWith(`${id}/`)) changements.set(c, null);
    changements.set('partage.json', { texte: JSON.stringify(reste, null, 1) + '\n' });
    changements.set('README.md', { texte: accueil(reste) });
    return { changements, resultat: null };
  });
  const r = await releaseParNom(pont, partage, id);
  if (r) await demander(pont, 'DELETE', `repos/${partage}/releases/${r.id}`);
}

/** Copie de secours d'un dépôt externe : son code et les fichiers de sa dernière version, dans la fiche chiffrée ou dans une Release de l'archive. */
export async function secourir(pont: Pont, depot: string, archive: Archive, e: Entree, etape: (s: string) => void, fini: (i: Instantane | null) => void): Promise<number> {
  if (e.source.type !== 'github') throw new Souci('saisie', t.publication.fichePasDepotGithub);
  const source = e.source.depot, tag = `secours-${e.id}`;
  const version = await dernierRelease(pont, source);
  const envois: { nom: string; origine: Origine }[] = [
    { nom: `code-${new Date().toLocaleDateString('sv')}.zip`, origine: { type: 'source', depot: source } },
    ...(version?.assets ?? []).map((a) => ({ nom: `${version!.tag_name}-${a.name}`, origine: { type: 'release', depot: source, fichier: a.id } as Origine })),
  ];
  if (archive.coffre) {
    const secours = [];
    for (const f of envois) { etape(t.publication.copieDe(f.nom)); const c = await pont.recuperer({ id: `secours-${e.id}`, origine: f.origine, nom: f.nom }); secours.push({ nom: f.nom, taille: c.taille, chemin: c.chemin }); }
    const l = await archive.lire(e), { donnees, guide } = decouper(l.texte);
    fini(await archive.enregistrer({ id: e.id, categorie: e.categorie, entete: donnees as unknown as Entete, guide, images: l.images, fichiers: l.fichiers, secours, depart: { categorie: e.categorie, sha: l.version } }));
    return envois.length;
  }
  const r = await garantirRelease(pont, depot, tag, t.publication.copieDeSecours(e.titre), t.publication.copieDepuis(`https://github.com/${source}`));
  const deja = new Set(r.assets.map((a) => a.name)), neufs = new Set<string>();
  for (const f of envois) {
    if (deja.has(f.nom)) { neufs.add(f.nom); continue; }
    etape(t.publication.copieDe(f.nom));
    neufs.add((await pont.copier({ id: `secours-${e.id}`, origine: f.origine, nom: f.nom, release: r.id, partage: false })).nom);
  }
  // L'ancienne copie ne part qu'une fois la nouvelle complète.
  for (const a of r.assets) if (!neufs.has(a.name)) await demander(pont, 'DELETE', `repos/${depot}/releases/assets/${a.id}`);
  return envois.length;
}
