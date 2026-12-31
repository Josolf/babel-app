import { parse, stringify } from 'yaml';
import type { Element, Entete, Entree, FichierRelease, Image, Parcours, Probleme, Source } from './types.ts';
import { LISTE_SALLES, estSalle } from './salles.ts';
import { depotDe, EXTENSIONS_IMAGE, ID_VALIDE, LIMITE_PETIT_FICHIER } from './types.ts';
import { categorieValide, veutDesCaptures } from './categories.ts';

const ENTETE = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/;

/** Sépare l'en-tête YAML du guide. Lève une erreur lisible si l'en-tête est absent ou illisible. */
export function decouper(texte: string): { donnees: Record<string, unknown>; guide: string } {
  const propre = texte.replace(/^\uFEFF/, '');
  const m = ENTETE.exec(propre);
  if (!m) throw new Error("l'en-tête entre deux lignes « --- » est absent");
  let donnees: unknown;
  // Schéma « core » : une date reste un texte.
  try { donnees = parse(m[1]!, { schema: 'core' }); }
  catch (e) { throw new Error(`l'en-tête est illisible : ${(e as Error).message.split('\n')[0]}`); }
  if (!donnees || typeof donnees !== 'object' || Array.isArray(donnees)) throw new Error("l'en-tête est vide");
  return { donnees: donnees as Record<string, unknown>, guide: propre.slice(m[0].length).replace(/^\s*\n/, '') };
}

export function composer(entete: Partial<Entete>, guide: string): string {
  const ordre: (keyof Entete)[] = ['titre', 'resume', 'etiquettes', 'etat', 'source', 'partage', 'licence', 'ajoute_le', 'verifie_le', 'voir_aussi', 'salle'];
  const objet: Record<string, unknown> = {};
  for (const cle of ordre) {
    const v = entete[cle];
    if (v === undefined || v === '' || (Array.isArray(v) && v.length === 0)) continue;
    objet[cle] = v;
  }
  return `---\n${stringify(objet, { lineWidth: 0 })}---\n\n${guide.trim()}\n`;
}

const texteDe = (v: unknown) => (typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : '');
const DATE = /^\d{4}-\d{2}-\d{2}$/;
export const DEPOT_VALIDE = /^[A-Za-z0-9](?:[A-Za-z0-9-]*)\/[A-Za-z0-9._-]+$/;
export const WINGET_VALIDE = /^[A-Za-z0-9][A-Za-z0-9.+_-]*$/;
export const NOM_FICHIER_VALIDE = /^[^\\/:*?"<>|\u0000-\u001f]+$/;

function lireSource(v: unknown, err: (m: string) => void): Source | undefined {
  /** Dépôt facultatif d'un logiciel : undefined s'il est mal écrit. */
  const depotEnPlus = (x: unknown): { depot?: string } | undefined => {
    const depot = texteDe(x);
    if (depot && !DEPOT_VALIDE.test(depot)) { err('« source.depot » doit être de la forme proprietaire/nom'); return; }
    return depot ? { depot } : {};
  };
  if (!v || typeof v !== 'object') { err('le champ « source » est obligatoire (type : github, winget, lien, fichiers ou aucune)'); return; }
  const s = v as Record<string, unknown>;
  switch (s.type) {
    case 'github': {
      const depot = texteDe(s.depot);
      if (!DEPOT_VALIDE.test(depot)) { err('« source.depot » doit être de la forme proprietaire/nom'); return; }
      return { type: 'github', depot, ...(s.copie_secours === true ? { copie_secours: true } : {}) };
    }
    case 'winget': {
      const id = texteDe(s.id);
      if (!WINGET_VALIDE.test(id)) { err('« source.id » doit être un identifiant winget, par exemple 7zip.7zip'); return; }
      const lien = texteDe(s.lien);
      if (lien && !/^https:\/\//.test(lien)) { err('« source.lien » doit commencer par https://'); return; }
      const plus = depotEnPlus(s.depot);
      return plus && { type: 'winget', id, ...(lien ? { lien } : {}), ...plus };
    }
    case 'lien': {
      const url = texteDe(s.url);
      if (!/^https:\/\/[^\s]+$/.test(url)) { err('« source.url » doit commencer par https://'); return; }
      const plus = depotEnPlus(s.depot);
      return plus && { type: 'lien', url, ...plus };
    }
    case 'fichiers': {
      const fichiers: FichierRelease[] = [];
      for (const f of Array.isArray(s.fichiers) ? s.fichiers as Record<string, unknown>[] : []) {
        const nom = texteDe(f?.nom), release = texteDe(f?.release), sha256 = texteDe(f?.sha256), taille = Number(f?.taille);
        if (!NOM_FICHIER_VALIDE.test(nom) || !release || !/^[0-9a-f]{64}$/.test(sha256) || !(taille > 0)) {
          err(`« source.fichiers » : « ${nom || 'sans nom'} » doit avoir un nom, une release, une taille et une empreinte sha256`);
          return;
        }
        fichiers.push({ nom, release, taille, sha256 });
      }
      return fichiers.length ? { type: 'fichiers', fichiers } : { type: 'fichiers' };
    }
    case 'aucune': return { type: 'aucune' };
    default: err(`« source.type » inconnu : ${texteDe(s.type) || 'vide'} (attendu : github, winget, lien, fichiers ou aucune)`);
  }
}

/** Texte hors des blocs de code, où `![x](y)` n'est qu'un exemple. */
export function sansCode(guide: string): string {
  return guide.replace(/^(```|~~~)[\s\S]*?^\1[^\n]*$/gm, (b) => b.replace(/[^\n]/g, ' ')).replace(/`[^`\n]*`/g, (b) => ' '.repeat(b.length));
}

export function liens(guide: string): { image: boolean; texte: string; cible: string; ligne: number }[] {
  const resultat = [];
  const net = sansCode(guide);
  for (const m of net.matchAll(/(!?)\[([^\]]*)\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g)) {
    resultat.push({ image: m[1] === '!', texte: m[2]!, cible: m[3]!, ligne: net.slice(0, m.index).split('\n').length });
  }
  return resultat;
}

const decoder = (s: string) => { try { return decodeURIComponent(s); } catch { return s; } };

const nomLisible = (fichier: string) =>
  fichier.replace(/\.[^.]+$/, '').replace(/^\d+[-_ ]*/, '').replace(/[-_]+/g, ' ').replace(/^./, (c) => c.toUpperCase());

export interface Contexte {
  /** Identifiants des autres fiches, pour vérifier « voir_aussi » ; absent = pas de vérification. */
  ids?: Set<string>;
}

/**
 * Lit une fiche et la contrôle. `elements` : les fichiers du dossier de la fiche, chemins relatifs à ce dossier.
 * L'entrée est absente si une erreur empêche de la publier.
 */
export function lireFiche(categorie: string, id: string, texte: string, elements: Element[], contexte: Contexte = {}): { entree?: Entree; guide: string; problemes: Probleme[] } {
  const chemin = `${categorie}/${id}/README.md`;
  const problemes: Probleme[] = [];
  const erreur = (message: string, ou = chemin, ligne?: number) => { problemes.push({ niveau: 'erreur', chemin: ou, message, ...(ligne ? { ligne } : {}) }); };

  if (!categorieValide(categorie)) erreur(`le dossier « ${categorie} » ne peut pas servir de catégorie : minuscules sans accent, avec des tirets`);
  if (!ID_VALIDE.test(id)) erreur(`le dossier « ${id} » doit être en minuscules, sans accent, avec des tirets`);

  let donnees: Record<string, unknown>, guide: string;
  try { ({ donnees, guide } = decouper(texte)); }
  catch (e) { erreur((e as Error).message); return { guide: '', problemes }; }

  const titre = texteDe(donnees.titre), resume = texteDe(donnees.resume);
  if (!titre) erreur('le champ « titre » est obligatoire');
  if (!resume) erreur('le champ « resume » est obligatoire');
  if (resume.length > 200) erreur(`le résumé fait ${resume.length} caractères, 200 au plus`);
  const source = lireSource(donnees.source, erreur);

  const etat = texteDe(donnees.etat) || 'actif';
  if (!['actif', 'en-pause', 'archive'].includes(etat)) erreur(`« etat » inconnu : ${etat} (attendu : actif, en-pause ou archive)`);
  const partage = texteDe(donnees.partage) || 'prive';
  if (!['prive', 'partageable'].includes(partage)) erreur(`« partage » inconnu : ${partage} (attendu : prive ou partageable)`);

  const liste = (cle: string): string[] => {
    const v = donnees[cle];
    if (v === undefined || v === null) return [];
    if (!Array.isArray(v)) { erreur(`« ${cle} » doit être une liste : [a, b]`); return []; }
    return [...new Set(v.map(texteDe).filter(Boolean))];
  };
  const salle = texteDe(donnees.salle);
  if (salle && !estSalle(salle)) erreur(`« salle » inconnue : ${salle} (attendu : ${LISTE_SALLES.join(', ')})`);
  const etiquettes = liste('etiquettes'), voir_aussi = liste('voir_aussi');
  if (contexte.ids) for (const autre of voir_aussi) if (!contexte.ids.has(autre)) erreur(`« voir_aussi » cite une fiche inconnue : ${autre}`);

  const date = (cle: string): string | undefined => {
    const v = texteDe(donnees[cle]);
    if (!v) return;
    if (!DATE.test(v) || Number.isNaN(Date.parse(v))) { erreur(`« ${cle} » doit être une date AAAA-MM-JJ`); return; }
    return v;
  };
  const ajoute_le = date('ajoute_le'), verifie_le = date('verifie_le');

  const presents = new Set(elements.map((e) => e.chemin));
  const lignesEntete = texte.slice(0, texte.indexOf(guide)).split('\n').length - 1;
  const legendes = new Map<string, string>();
  const versFiches = new Set<string>();
  let imagesDuGuide = 0;
  for (const l of liens(guide)) {
    const ligne = l.ligne + lignesEntete, cible = decoder(l.cible).replace(/^\.\//, '');
    if (l.image) {
      if (/^[a-z]+:/i.test(cible)) erreur(`image distante refusée, à copier dans images/ : ${cible}`, chemin, ligne);
      else if (cible.includes('..') || cible.startsWith('/') || cible.includes('\\')) erreur(`l'image sort du dossier de la fiche : ${cible}`, chemin, ligne);
      else if (!presents.has(cible)) erreur(`image introuvable : ${cible}`, chemin, ligne);
      else { imagesDuGuide++; if (l.texte && !legendes.has(cible)) legendes.set(cible, l.texte); }
      continue;
    }
    if (cible.startsWith('#') || /^(https?|mailto):/i.test(cible)) continue;
    if (/^[a-z][a-z0-9+.-]*:/i.test(cible)) { erreur(`type de lien refusé : ${cible}`, chemin, ligne); continue; }
    const net = cible.split('#')[0]!;
    // Seule sortie permise du dossier : vers une autre fiche.
    const autre = /^(?:\.\.\/([a-z0-9-]+)|\.\.\/\.\.\/([a-z0-9-]+)\/([a-z0-9-]+))(?:\/(?:README\.md)?)?$/.exec(net);
    if (autre) {
      const idAutre = autre[3] ?? autre[1]!;
      if (contexte.ids && !contexte.ids.has(idAutre)) erreur(`le lien mène à une fiche inconnue : ${cible}`, chemin, ligne);
      else if (idAutre !== id) versFiches.add(idAutre);
    } else if (net.includes('..') || net.startsWith('/') || net.includes('\\')) erreur(`le lien sort du dossier de la fiche : ${cible}`, chemin, ligne);
    else if (!presents.has(net)) erreur(`fichier introuvable : ${cible}`, chemin, ligne);
  }

  const images: Image[] = [];
  const fichiers: Entree['fichiers'] = [];
  for (const e of [...elements].sort((a, b) => (a.chemin < b.chemin ? -1 : a.chemin > b.chemin ? 1 : 0))) {
    if (e.taille > LIMITE_PETIT_FICHIER) erreur(`${(e.taille / 1048576).toFixed(1)} Mo : au-delà de 5 Mo, le fichier va dans une Release`, `${categorie}/${id}/${e.chemin}`);
    if (/^images\/[^/]+$/.test(e.chemin)) {
      const nom = e.chemin.slice(7);
      if (!EXTENSIONS_IMAGE.test(nom)) erreur("ce n'est pas une image (webp, png, jpg ou gif)", `${categorie}/${id}/${e.chemin}`);
      else images.push({ nom, legende: legendes.get(e.chemin) ?? nomLisible(nom) });
    } else if (e.chemin.startsWith('fichiers/')) fichiers.push({ nom: e.chemin.slice(9), taille: e.taille });
  }

  const manques: string[] = [];
  const corps = sansCode(guide).replace(/<!--[\s\S]*?-->/g, '').replace(/^#.*$/gm, '').replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\s+/g, ' ').trim();
  // Un outil qui a son dépôt GitHub est expliqué par le README de ce dépôt, que l'app affiche dans la fiche.
  const distant = !!source && !!depotDe(source);
  const illustree = veutDesCaptures(categorie);
  if (illustree ? !distant && corps.length < 120 : source?.type === 'aucune' && !corps && !imagesDuGuide) manques.push(illustree ? 'guide' : 'texte');
  if (illustree && !distant && images.filter((i) => !i.nom.startsWith('00-couverture')).length + imagesDuGuide === 0) manques.push('captures');
  if (source?.type === 'fichiers' && !fichiers.length && !source.fichiers?.length) manques.push('fichiers');

  if (problemes.some((p) => p.niveau === 'erreur')) return { guide, problemes };
  const licence = texteDe(donnees.licence);
  const entree: Entree = {
    id, categorie, titre, resume, etiquettes, etat: etat as Entree['etat'], source: source!, partage: partage as Entree['partage'],
    ...(licence ? { licence } : {}), ...(ajoute_le ? { ajoute_le } : {}), ...(verifie_le ? { verifie_le } : {}),
    voir_aussi, ...(salle ? { salle } : {}), images, fichiers, liens: [...versFiches].sort(), manques,
  };
  return { entree, guide, problemes };
}

export function lireParcours(id: string, texte: string, ids?: Set<string>): { parcours?: Parcours; guide: string; problemes: Probleme[] } {
  const chemin = `parcours/${id}.md`;
  const problemes: Probleme[] = [];
  const erreur = (message: string) => { problemes.push({ niveau: 'erreur', chemin, message }); };
  if (!ID_VALIDE.test(id)) erreur(`le nom « ${id} » doit être en minuscules, sans accent, avec des tirets`);
  let donnees: Record<string, unknown>, guide: string;
  try { ({ donnees, guide } = decouper(texte)); }
  catch (e) { erreur((e as Error).message); return { guide: '', problemes }; }
  const titre = texteDe(donnees.titre), resume = texteDe(donnees.resume);
  if (!titre) erreur('le champ « titre » est obligatoire');
  if (!resume) erreur('le champ « resume » est obligatoire');
  if (donnees.etiquettes !== undefined && !Array.isArray(donnees.etiquettes)) erreur('« etiquettes » doit être une liste : [a, b]');
  const etiquettes = Array.isArray(donnees.etiquettes) ? [...new Set(donnees.etiquettes.map(texteDe).filter(Boolean))] : [];
  const etapes: Parcours['etapes'] = [];
  const vus = new Set<string>();
  for (const e of Array.isArray(donnees.etapes) ? donnees.etapes as Record<string, unknown>[] : []) {
    const fiches = (Array.isArray(e?.fiches) ? e.fiches : []).map(texteDe).filter(Boolean);
    for (const f of fiches) {
      if (ids && !ids.has(f)) erreur(`étape « ${texteDe(e.titre)} » : fiche inconnue : ${f}`);
      if (vus.has(f)) erreur(`la fiche ${f} est citée deux fois`);
      vus.add(f);
    }
    etapes.push({ titre: texteDe(e?.titre) || 'Étape', fiches });
  }
  if (!vus.size) erreur('« etapes » doit citer au moins une fiche');
  if (problemes.length) return { guide, problemes };
  return { parcours: { id, titre, resume, ...(etiquettes.length ? { etiquettes } : {}), etapes }, guide, problemes };
}
