/** D'une bibliothèque en clair vers l'archive chiffrée ouverte sur cet appareil. L'ancien dépôt n'est que lu. */
import { composer, decouper, lireFiche } from '../../../noyau/fiche.ts';
import { t } from '../../../noyau/textes.ts';
import type { Entete, Entree } from '../../../noyau/types.ts';
import { archiveClaire, infosDe, type Archive, type Changement, type Coffre } from './archive.ts';
import type { Instantane } from './depot.ts';
import { depuisBase64, versBase64 } from './images.ts';
import { demander, Souci, type Pont } from './pont.ts';
import { releaseParNom } from './releases.ts';

const CLE = 'babel.ancien';
/** L'ancien dépôt, tant que la recopie n'est pas finie. */
export const ancienDepot = {
  lire: () => localStorage.getItem(CLE), noter: (d: string) => localStorage.setItem(CLE, d), oublier: () => localStorage.removeItem(CLE),
};

export type Avance = (quoi: 'lecture' | 'envoi' | 'comparaison', n: number, total: number) => void;
export interface Bilan { fiches: number; images: number; fichiers: number; ecarts: string[] }

interface Piece { nom: string; taille: number; sha256: string; source: { base64: string } | { fichier: string } }
interface Prevue { id: string; rayon: string; infos: object; texte: string; pieces: Piece[] }

async function sha256(o: Uint8Array): Promise<string> { return [...new Uint8Array(await crypto.subtle.digest('SHA-256', o as BufferSource))].map((x) => x.toString(16).padStart(2, '0')).join(''); }
/** Quelques demandes à la fois : assez pour aller vite, pas assez pour gêner GitHub. */
async function enParallele<A, B>(l: A[], f: (a: A, i: number) => Promise<B>, combien = 4): Promise<B[]> {
  const r: B[] = new Array(l.length); let n = 0;
  await Promise.all(Array.from({ length: Math.min(combien, l.length) }, async () => { while (n < l.length) { const i = n++; r[i] = await f(l[i]!, i); } }));
  return r;
}
const COCHES = 'babel.coches';
function coches(): Record<string, string[]> {
  const r: Record<string, string[]> = {};
  try { for (const k of Object.keys(JSON.parse(localStorage.getItem(COCHES) ?? '{}'))) { const [p, f] = k.split('/'); if (p && f) (r[p] ??= []).push(f); } } catch { /* rien de coché */ }
  return r;
}

export async function recopier(pont: Pont, ancien: string, archive: Archive & { coffre: Coffre }, dire: Avance): Promise<{ bilan: Bilan; etat: Instantane }> {
  const source = archiveClaire(pont, ancien), avant = await source.charger();
  if (avant.horsLigne) throw new Souci('hors_ligne', t.depot.ilFautConnexionPourPublier);
  if (avant.illisibles.length) throw new Souci('saisie', avant.illisibles.map((x) => `${x.chemin} : ${x.message}`).join('\n'));
  const { catalogue, arbre } = avant, ids = new Set(catalogue.entrees.map((e) => e.id));
  // Un parcours devient une fiche avec des étapes. Son nom peut être déjà pris.
  const parcours = catalogue.parcours.map((p) => { let id = p.id; while (ids.has(id)) id = `${id}-parcours`; ids.add(id); return { p, id }; });
  const total = catalogue.entrees.length + parcours.length;
  let lues = 0;

  const petite = async (nom: string, sha: string): Promise<Piece> => {
    const r = await demander(pont, 'GET', `repos/${ancien}/git/blobs/${sha}`), base64 = String(r.corps.content).replace(/\s/g, ''), o = depuisBase64(base64);
    return { nom, taille: o.length, sha256: await sha256(o), source: { base64: versBase64(o) } };
  };
  const prevoirFiche = async (e: Entree): Promise<Prevue> => {
    const base = `${e.categorie}/${e.id}/`, lue = await source.lire(e);
    let texte = lue.texte;
    const pieces: Piece[] = [];
    for (const [c, n] of arbre) if (c.startsWith(base) && c !== `${base}README.md`) pieces.push(await petite(c.slice(base.length), n.sha));
    const grosse = async (dossier: string, nom: string, fichier: number, attendu: string | null) => {
      const choisi = await pont.recuperer({ id: 'conversion', origine: { type: 'release', depot: ancien, fichier }, nom, sha256: attendu });
      pieces.push({ nom: `${dossier}/${nom}`, taille: choisi.taille, sha256: attendu?.replace(/^sha256:/, '') ?? '', source: { fichier: choisi.chemin } });
    };
    // Les gros fichiers étaient à part, dans des Releases : ils rejoignent leur fiche.
    if (e.source.type === 'fichiers' && e.source.fichiers) {
      for (const f of e.source.fichiers) {
        const a = (await releaseParNom(pont, ancien, f.release))?.assets.find((x) => x.name === f.nom);
        if (!a) throw new Souci('introuvable', t.conversion.ecartPiece(e.id, f.nom));
        await grosse('fichiers', f.nom, a.id, f.sha256);
      }
      const { donnees, guide } = decouper(texte);
      texte = composer({ ...donnees, source: { type: 'fichiers' } } as Partial<Entete>, guide);
    }
    if (e.source.type === 'github') for (const a of (await releaseParNom(pont, ancien, `secours-${e.id}`))?.assets ?? []) await grosse('secours', a.name, a.id, a.digest ?? null);
    const r = lireFiche(e.categorie, e.id, texte, pieces.map((p) => ({ chemin: p.nom, taille: p.taille })), { ids, sansLimite: true });
    if (!r.entree) throw new Souci('saisie', `${e.id} : ${r.problemes[0]?.message ?? t.rattraper.pageIllisible}`);
    return { id: e.id, rayon: e.categorie, infos: infosDe(r.entree), texte, pieces };
  };
  const prevoirParcours = async ({ p, id }: (typeof parcours)[number]): Promise<Prevue> => {
    const { guide } = decouper(await pont.texte(arbre.get(`parcours/${p.id}.md`)!.sha, ancien));
    const texte = composer({ titre: p.titre, resume: p.resume, etiquettes: p.etiquettes ?? [], etat: 'actif', source: { type: 'aucune' }, partage: 'prive', voir_aussi: [], etapes: p.etapes }, guide.trim() || t.conversion.modeleEtapes);
    const r = lireFiche('procedures', id, texte, [], { ids, sansLimite: true });
    if (!r.entree) throw new Souci('saisie', `${id} : ${r.problemes[0]?.message ?? t.rattraper.pageIllisible}`);
    return { id, rayon: 'procedures', infos: infosDe(r.entree), texte, pieces: [] };
  };

  let etat = await archive.charger();
  /** Ce qui distingue une fiche de l'archive de celle qui est prévue. */
  const ecarts = async (x: Prevue): Promise<string[]> => {
    const e = etat.catalogue.entrees.find((y) => y.id === x.id);
    if (!e) return [t.conversion.ecartAbsente(x.id)];
    const lue = await archive.lire(e), r = lue.texte === x.texte && e.categorie === x.rayon ? [] : [t.conversion.ecartTexte(x.id)];
    const la = [...lue.images.map((j) => ({ ...j, nom: `images/${j.nom}` })), ...lue.fichiers.map((j) => ({ ...j, nom: `fichiers/${j.nom}` })), ...lue.secours.map((j) => ({ ...j, nom: `secours/${j.nom}` }))];
    for (const p of x.pieces) {
      const j = la.find((y) => y.nom === p.nom);
      // Sans empreinte d'origine, la taille et le déchiffrement vérifié morceau par morceau font foi.
      if (!j || j.taille !== p.taille || (await pont.moteur('empreinte', { id: x.id, jeton: e.jeton, nom: p.nom, suivi: 'conversion' }) !== p.sha256 && p.sha256)) r.push(t.conversion.ecartPiece(x.id, p.nom));
    }
    for (const j of la) if (!x.pieces.some((p) => p.nom === j.nom)) r.push(t.conversion.ecartPiece(x.id, j.nom));
    return r;
  };

  const rayons = Object.entries(catalogue.categories ?? {}).map(([rayon, valeur]) => ({ type: 'rayon', rayon, valeur }) as Changement);
  const bilan: Bilan = { fiches: total, images: 0, fichiers: 0, ecarts: [] }, tout: Prevue[] = [];
  let lot: Changement[] = rayons, poids = 0;
  const envoyer = async () => { if (!lot.length) return; dire('envoi', lues, total); etat = await archive.coffre.publier(lot, 'conversion'); lot = []; poids = 0; };
  const prevues = [...catalogue.entrees.map((e) => () => prevoirFiche(e)), ...parcours.map((p) => () => prevoirParcours(p))];
  for (let i = 0; i < prevues.length; i += 8) {
    for (const x of await enParallele(prevues.slice(i, i + 8), async (f) => { const r = await f(); dire('lecture', ++lues, total); return r; })) {
      bilan.images += x.pieces.filter((p) => p.nom.startsWith('images/')).length;
      bilan.fichiers += x.pieces.filter((p) => !p.nom.startsWith('images/')).length;
      // Une recopie interrompue reprend où elle en était.
      const deja = etat.catalogue.entrees.find((e) => e.id === x.id);
      if (!deja || (await ecarts(x)).length) {
        lot.push({ type: 'fiche', id: x.id, rayon: x.rayon, base: deja?.jeton ?? null, infos: x.infos, texte: x.texte, pieces: x.pieces.map(({ nom, source: s }) => ({ nom, source: s })) });
        poids += x.pieces.reduce((s, p) => s + ('base64' in p.source ? p.taille : 0), 0);
      }
      // Le contenu ne sert plus : seule son empreinte reste, pour la comparaison.
      tout.push({ ...x, pieces: x.pieces.map((p) => ({ ...p, source: { base64: '' } })) });
    }
    if (poids > 8e6 || lot.length > 40 || lot.some((c) => c.type === 'fiche' && c.pieces.some((p) => 'fichier' in p.source))) await envoyer();
  }
  const cochees = coches();
  for (const { p, id } of parcours) if (cochees[p.id]) lot.push({ type: 'petit', cle: `coches/${id}`, valeur: cochees[p.id] });
  await envoyer();

  // Les copies de l'appareil sont jetées : la comparaison relit ce que GitHub a vraiment gardé.
  await pont.cacheVider();
  etat = await archive.charger();
  let comparees = 0;
  bilan.ecarts = (await enParallele(tout, async (x) => { const r = await ecarts(x); dire('comparaison', ++comparees, total); return r; })).flat();
  if (!bilan.ecarts.length) localStorage.removeItem(COCHES);
  return { bilan, etat };
}
