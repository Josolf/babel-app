import { t } from '../../../noyau/textes.ts';
import { parse, stringify } from 'yaml';
import { composer, decouper, lireFiche, lireParcours } from '../../../noyau/fiche.ts';
import { composerCategories, FICHIER_CATEGORIES } from '../../../noyau/categories.ts';
import { GENERE, genererIndex, pagesOrphelines } from '../../../noyau/index.ts';
import { chercherSecrets } from '../../../noyau/secrets.ts';
import type { Catalogue, Categorie, Element, Entete, Entree, Etat, InfosCategorie, Probleme } from '../../../noyau/types.ts';
import { cheminFiche, cheminParcours, rattraper } from '../../../noyau/rattraper.ts';
import { CATEGORIES } from '../../../noyau/types.ts';
import { empreinte, publier, type Arbre, type Changements, type Contenu, type Instantane } from './depot.ts';
import { Souci, type PontApi } from './pont.ts';

/** Un fichier de la fiche : déjà dans le dépôt (`sha`) ou dans l'archive chiffrée (`deja` : version et nom d'origine), ou nouveau (`base64`, ou `chemin` d'un fichier choisi). */
export interface Joint { nom: string; taille: number; sha?: string; base64?: string; deja?: { jeton: string; nom: string }; chemin?: string }

export interface Fiche {
  id: string;
  categorie: Categorie;
  entete: Entete;
  guide: string;
  images: Joint[];
  fichiers: Joint[];
  /** Copies de secours d'un dépôt, dans l'archive chiffrée. */
  secours?: Joint[];
  /** Étape de parcours où ranger la fiche : « pc-neuf/L'essentiel ». `undefined` : ne rien changer. */
  parcours?: { id: string; etape: string } | null;
  /** Catégorie à créer avec la fiche, sous l'identifiant `categorie`. */
  nouvelleCategorie?: InfosCategorie;
  /** Version de départ, pour repérer une modification faite ailleurs. Absent pour une nouvelle fiche. */
  depart?: { categorie: Categorie; sha: string };
}

export class Conflit extends Souci {
  leur: string;
  sha: string;
  constructor(leur: string, sha: string) { super('conflit', t.operations.ficheEteModifieeAilleursDepuis); this.leur = leur; this.sha = sha; }
}
export class Refus extends Souci {
  problemes: Probleme[];
  constructor(problemes: Probleme[]) { super('saisie', problemes[0]?.message ?? t.operations.ficheContientErreurs); this.problemes = problemes; }
}

const contenu = (j: Joint): Contenu => (j.sha ? { sha: j.sha } : { base64: j.base64! });
const elements = (f: Fiche): Element[] => [
  { chemin: 'README.md', taille: 0 },
  ...f.images.map((i) => ({ chemin: `images/${i.nom}`, taille: i.taille })),
  ...f.fichiers.map((i) => ({ chemin: `fichiers/${i.nom}`, taille: i.taille })),
];

/** Les mêmes contrôles que ceux de GitHub, avant tout envoi. */
export function controler(f: Fiche, catalogue: Catalogue, chiffree?: { retirees: string[] }): { entree?: Entree; texte: string; problemes: Probleme[] } {
  const texte = composer(f.entete, f.guide);
  // Une fiche à la corbeille peut revenir : les liens vers elle restent bons.
  const ids = new Set([...catalogue.entrees.map((e) => e.id), ...chiffree?.retirees ?? [], f.id]);
  const r = lireFiche(f.categorie, f.id, texte, elements(f), { ids, sansLimite: !!chiffree });
  const problemes = [...r.problemes, ...chercherSecrets(`${f.categorie}/${f.id}/README.md`, texte)];
  if (!f.depart && catalogue.entrees.some((e) => e.id === f.id)) problemes.unshift({ niveau: 'erreur', chemin: f.id, message: t.operations.ficheAppelleDeja(f.id) });
  const autres = [...f.images, ...f.fichiers].map((j) => j.nom.toLowerCase());
  if (new Set(autres).size !== autres.length) problemes.push({ niveau: 'erreur', chemin: f.id, message: t.operations.deuxFichiersPortentMemeNom });
  return { ...(r.entree ? { entree: r.entree } : {}), texte, problemes };
}

/** Range (ou retire) une fiche dans un parcours. */
export function placer(texte: string, id: string, etape: string | null): string {
  const { guide } = decouper(texte);
  const donnees = parse(/^---\n([\s\S]*?)\n---/.exec(texte)![1]!, { schema: 'core' }) as { etapes: { titre: string; fiches: string[] }[] };
  donnees.etapes = donnees.etapes.map((e) => ({ ...e, fiches: (e.fiches ?? []).filter((f) => f !== id) }));
  if (etape) {
    const e = donnees.etapes.find((x) => x.titre === etape);
    if (e) e.fiches.push(id); else donnees.etapes.push({ titre: etape, fiches: [id] });
  }
  donnees.etapes = donnees.etapes.filter((e) => e.fiches.length);
  return `---\n${stringify(donnees, { lineWidth: 0 })}---\n\n${guide.trim()}\n`;
}

type Base = { arbre: Arbre; lire: (chemin: string) => Promise<string> };

async function majParcours(base: Base, catalogue: Catalogue, changements: Changements, id: string, cible: { id: string; etape: string } | null): Promise<void> {
  for (const p of catalogue.parcours) {
    const ici = p.etapes.find((e) => e.fiches.includes(id)), voulu = cible?.id === p.id ? cible.etape : null;
    if ((ici?.titre ?? null) === voulu) continue;
    const chemin = `parcours/${p.id}.md`;
    const texte = placer(await base.lire(chemin), id, voulu);
    const r = lireParcours(p.id, texte);
    if (!r.parcours) throw new Souci('saisie', t.operations.parcoursSeraitVideYGarder(p.titre));
    changements.set(chemin, { texte });
    Object.assign(p, r.parcours);
  }
}

async function finir(base: Base, catalogue: Catalogue, changements: Changements): Promise<void> {
  const empreintes: Record<string, string> = {};
  for (const c of [...catalogue.entrees.map(cheminFiche), ...catalogue.parcours.map(cheminParcours), ...(catalogue.categories ? [FICHIER_CATEGORIES] : [])]) {
    const n = changements.get(c), e = n && 'texte' in n ? await empreinte(n.texte) : catalogue.empreintes?.[c];
    if (e) empreintes[c] = e;
  }
  const index = genererIndex({ ...catalogue, empreintes }, await base.lire('README.md'));
  for (const [chemin, texte] of index) changements.set(chemin, { texte });
  const attendus = new Set(index.keys());
  for (const chemin of base.arbre.keys()) if (/^parcours\/[^/]+\.winget\.json$/.test(chemin) && !attendus.has(chemin)) changements.set(chemin, null);
  for (const c of pagesOrphelines(base.arbre.keys(), attendus)) if ((await base.lire(c)).startsWith(GENERE)) changements.set(c, null);
}

/** Repart de l'état réel du dépôt : une fiche ajoutée à la main sur GitHub entre dans l'index à la première publication. */
const catalogueDe = async (base: Base) => (await rattraper(JSON.parse(await base.lire('catalogue.json')) as Catalogue, base.arbre, base.lire)).catalogue;
const dossier = (arbre: Arbre, prefixe: string) => [...arbre.keys()].filter((c) => c.startsWith(prefixe));

const infosConnues = (c: Catalogue, id: string) => id in CATEGORIES || !!c.categories?.[id] || c.entrees.some((e) => e.categorie === id);

export async function enregistrer(pont: PontApi, depot: string, f: Fiche): Promise<Instantane | null> {
  const message = `${f.depart ? t.operations.modification : t.operations.ajout} : ${f.entete.titre}`;
  const { instantane } = await publier(pont, depot, message, async (base) => {
    const catalogue = await catalogueDe(base);
    const prefixe = `${f.categorie}/${f.id}/`;
    if (f.depart) {
      const chemin = `${f.depart.categorie}/${f.id}/README.md`, actuel = base.arbre.get(chemin);
      if (!actuel) throw new Souci('introuvable', t.operations.ficheEteSupprimeeOuDeplacee);
      if (actuel.sha !== f.depart.sha) throw new Conflit(await base.lire(chemin), actuel.sha);
      if (f.depart.categorie !== f.categorie) {
        const citent = catalogue.entrees.filter((e) => e.id !== f.id && e.liens.includes(f.id));
        if (citent.length) throw new Souci('saisie', t.operations.impossibleChangerCategorieGuideMene(citent.map((e) => t.operations.entreGuillemets(e.titre)).join(', ')));
      }
    }
    const n = f.nouvelleCategorie && !infosConnues(catalogue, f.categorie) ? f.nouvelleCategorie : null;
    if (n) catalogue.categories = { ...catalogue.categories, [f.categorie]: { nom: n.nom.trim(), phrase: n.phrase.trim().replace(/\.$/, '') } };
    const c = controler(f, catalogue);
    const erreurs = c.problemes.filter((p) => p.niveau === 'erreur');
    if (erreurs.length || !c.entree) throw new Refus(erreurs);
    const changements: Changements = new Map();
    if (f.depart) for (const chemin of dossier(base.arbre, `${f.depart.categorie}/${f.id}/`)) changements.set(chemin, null);
    changements.set(`${prefixe}README.md`, { texte: c.texte });
    for (const i of f.images) changements.set(`${prefixe}images/${i.nom}`, contenu(i));
    for (const i of f.fichiers) changements.set(`${prefixe}fichiers/${i.nom}`, contenu(i));
    if (n) changements.set(FICHIER_CATEGORIES, { texte: composerCategories(catalogue.categories!) });
    catalogue.entrees = [...catalogue.entrees.filter((e) => e.id !== f.id), c.entree];
    if (f.parcours !== undefined) await majParcours(base, catalogue, changements, f.id, f.parcours);
    await finir(base, catalogue, changements);
    return { changements, resultat: null };
  });
  return instantane;
}

export async function changerEtat(pont: PontApi, depot: string, entree: Pick<Entree, 'id' | 'categorie' | 'titre'>, etat: Etat): Promise<Instantane | null> {
  const { instantane } = await publier(pont, depot, `${etat === 'archive' ? t.operations.archivage : t.operations.remiseEnService} : ${entree.titre}`, async (base) => {
    const catalogue = await catalogueDe(base), chemin = `${entree.categorie}/${entree.id}/README.md`;
    const { donnees, guide } = decouper(await base.lire(chemin));
    const changements: Changements = new Map([[chemin, { texte: composer({ ...donnees, etat } as Partial<Entete>, guide) }]]);
    catalogue.entrees = catalogue.entrees.map((e) => (e.id === entree.id ? { ...e, etat } : e));
    await finir(base, catalogue, changements);
    return { changements, resultat: null };
  });
  return instantane;
}

/** Supprime la fiche, la retire des « voir aussi » et des parcours. Refuse si un guide mène encore à elle. */
export async function supprimer(pont: PontApi, depot: string, entree: Pick<Entree, 'id' | 'categorie' | 'titre'>, confirmation: string): Promise<Instantane | null> {
  if (confirmation.trim() !== entree.titre) throw new Souci('saisie', t.operations.nomSaisiNeCorrespondPas);
  const { instantane } = await publier(pont, depot, `${t.operations.suppression} : ${entree.titre}`, async (base) => {
    const catalogue = await catalogueDe(base);
    const citent = catalogue.entrees.filter((e) => e.id !== entree.id && e.liens.includes(entree.id));
    if (citent.length) throw new Souci('saisie', t.operations.guideMeneFicheRetirerLien(citent.map((e) => t.operations.entreGuillemets(e.titre)).join(', ')));
    const changements: Changements = new Map();
    for (const chemin of dossier(base.arbre, `${entree.categorie}/${entree.id}/`)) changements.set(chemin, null);
    if (!changements.size) throw new Souci('introuvable', t.operations.ficheDejaEteSupprimee);
    for (const e of catalogue.entrees) if (e.id !== entree.id && e.voir_aussi.includes(entree.id)) {
      const chemin = `${e.categorie}/${e.id}/README.md`, { donnees, guide } = decouper(await base.lire(chemin));
      e.voir_aussi = e.voir_aussi.filter((v) => v !== entree.id);
      changements.set(chemin, { texte: composer({ ...donnees, voir_aussi: e.voir_aussi } as Partial<Entete>, guide) });
    }
    await majParcours(base, catalogue, changements, entree.id, null);
    catalogue.entrees = catalogue.entrees.filter((e) => e.id !== entree.id);
    await finir(base, catalogue, changements);
    return { changements, resultat: null };
  });
  return instantane;
}
