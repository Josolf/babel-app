import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import type { Catalogue, Element, Entete, Probleme } from './types.ts';
import { CATEGORIES, ID_VALIDE } from './types.ts';
import { categorieValide, FICHIER_CATEGORIES, infosCategorie, listeCategories, peutEtreCategorie, sourceProbable } from './categories.ts';
import { composer } from './fiche.ts';
import { lireDepot } from './depot.ts';
import { GENERE, genererIndex, pagesOrphelines } from './index.ts';
import { adresses, controler } from './liens.ts';
import { modeleGuide } from './modeles.ts';
import { cheminFiche, cheminParcours } from './rattraper.ts';
import { identifiant } from './recherche.ts';
import { scanner } from './scanner.ts';
import { chercherSecrets } from './secrets.ts';

/** La bibliothèque : le dossier courant, ou BABEL_RACINE. */
const racine = resolve(process.env.BABEL_RACINE ?? '.');
const lire = (chemin: string) => readFileSync(join(racine, chemin), 'utf8').replace(/\r\n/g, '\n');

function lister(): Element[] {
  const sortie = execFileSync('git', ['-c', 'core.quotepath=off', 'ls-files', '-z', '-co', '--exclude-standard'], { cwd: racine, encoding: 'utf8', maxBuffer: 1 << 28 });
  return [...new Set(sortie.split('\0').filter(Boolean))].filter((c) => existsSync(join(racine, c))).sort().map((chemin) => ({ chemin, taille: statSync(join(racine, chemin)).size }));
}

function afficher(problemes: Probleme[]): boolean {
  const github = !!process.env.GITHUB_ACTIONS;
  for (const p of problemes) {
    const ou = `${p.chemin}${p.ligne ? `:${p.ligne}` : ''}`;
    console.log(`${p.niveau === 'erreur' ? 'ERREUR   ' : 'attention'}  ${ou}\n           ${p.message}`);
    if (github) console.log(`::${p.niveau === 'erreur' ? 'error' : 'warning'} file=${p.chemin}${p.ligne ? `,line=${p.ligne}` : ''}::${p.message}`);
  }
  return problemes.some((p) => p.niveau === 'erreur');
}

const TEXTE = /\.(md|json|ya?ml|toml|txt|ts|tsx|js|mjs|cjs|css|html|py|ps1|psm1|cmd|bat|sh|rs|kt|java|cs|scad|ini|conf|cfg|xml|reg|csv|env|properties|gitignore|gitattributes)$|(^|\/)[^.]+$/i;

const empreinteGit = (t: string) => createHash('sha1').update(`blob ${Buffer.byteLength(t)}\0`).update(t).digest('hex');

const secretsDe = (elements: Element[]) => elements.filter((e) => TEXTE.test(e.chemin) && e.taille < 2e6 && !e.chemin.endsWith('package-lock.json')).flatMap((e) => chercherSecrets(e.chemin, lire(e.chemin)));

/** Le code lui-même, sans chercher de fiches. */
function secrets(): boolean {
  const echec = afficher(secretsDe(lister()));
  console.log(echec ? '\nSecret trouvé.' : 'Aucun secret.');
  return echec;
}

const EXEMPLES: Record<ReturnType<typeof sourceProbable>, Entete['source']> = { winget: { type: 'winget', id: 'Editeur.Logiciel' }, github: { type: 'github', depot: 'proprietaire/nom' }, lien: { type: 'lien', url: 'https://exemple.fr' }, fichiers: { type: 'fichiers' }, aucune: { type: 'aucune' } };

/** Fichiers générés : l'index, plus un modèle de fiche à copier par catégorie. */
function generer(catalogue: Catalogue): Map<string, string> {
  const chemins = [...catalogue.entrees.map(cheminFiche), ...catalogue.parcours.map(cheminParcours), ...(catalogue.categories ? [FICHIER_CATEGORIES] : [])];
  const sortie = genererIndex({ ...catalogue, empreintes: Object.fromEntries(chemins.map((c) => [c, empreinteGit(lire(c))])) }, lire('README.md'));
  for (const c of listeCategories(catalogue)) sortie.set(`modeles-de-fiche/${c}.md`, composer({
    titre: 'Nom de l’entrée', resume: 'Une phrase qui dit à quoi ça sert.', etiquettes: ['etiquette'], etat: 'actif',
    source: EXEMPLES[sourceProbable(c)],
    partage: 'prive', ajoute_le: '2026-01-31', verifie_le: '2026-01-31',
  }, modeleGuide(c)));
  return sortie;
}

function verifier(): boolean {
  const elements = lister();
  const { catalogue, problemes } = lireDepot(elements, lire);
  problemes.push(...secretsDe(elements));
  if (!problemes.some((p) => p.niveau === 'erreur')) {
    for (const [chemin, contenu] of generer(catalogue)) {
      if (!existsSync(join(racine, chemin)) || lire(chemin) !== contenu) problemes.push({ niveau: 'erreur', chemin, message: "l'index n'est pas à jour : lancer « npm run index »" });
    }
  }
  const echec = afficher(problemes);
  const n = catalogue.entrees.length, m = catalogue.entrees.filter((e) => e.manques.length).length;
  console.log(echec ? '\nContrôle en échec.' : `\nTout est bon : ${n} fiches, ${m} à compléter, ${catalogue.parcours.length} parcours.`);
  for (const e of catalogue.entrees) if (e.manques.length) console.log(`  à compléter : ${e.categorie}/${e.id} (${e.manques.join(', ')})`);
  return echec;
}

function index(): boolean {
  const { catalogue, problemes } = lireDepot(lister(), lire);
  if (afficher(problemes)) { console.log('\nIndex inchangé : corriger les erreurs d’abord.'); return true; }
  let n = 0;
  for (const [chemin, contenu] of generer(catalogue)) {
    if (existsSync(join(racine, chemin)) && lire(chemin) === contenu) continue;
    mkdirSync(dirname(join(racine, chemin)), { recursive: true });
    writeFileSync(join(racine, chemin), contenu); n++;
  }
  const attendus = new Set(generer(catalogue).keys());
  for (const c of pagesOrphelines(lister().map((e) => e.chemin), attendus)) if (lire(c).startsWith(GENERE)) { rmSync(join(racine, c)); n++; }
  console.log(`Index à jour : ${catalogue.entrees.length} fiches, ${n} fichier${n > 1 ? 's' : ''} modifié${n > 1 ? 's' : ''}.`);
  return false;
}

const AIDE = `Babel, en ligne de commande

  npm run nouveau -- <categorie> "<titre>" --resume "<une phrase>" [--github proprietaire/nom | --winget Id.Paquet | --lien https://...] [--etiquettes a,b] [--id mon-id]
  npm run index       recalcule le catalogue, le README et les pages de catégorie
  npm run verifier    contrôle les fiches, les secrets et l'index
  npm run liens       cherche les liens morts
  npm run scanner -- <dossier ou archive>
                      cherche secrets et données personnelles avant de joindre des fichiers

Catégories : ${Object.keys(CATEGORIES).join(', ')}, ou un nouveau nom de dossier, comme jeux-video`;

function nouveau(args: string[]): boolean {
  const { values: v, positionals: [categorie, titre] } = parseArgs({
    args, allowPositionals: true,
    options: { resume: { type: 'string' }, github: { type: 'string' }, winget: { type: 'string' }, lien: { type: 'string' }, etiquettes: { type: 'string' }, id: { type: 'string' } },
  });
  if (!categorie || !titre || !categorieValide(categorie)) { console.log(AIDE); return true; }
  const id = v.id ?? identifiant(titre);
  if (!ID_VALIDE.test(id)) { console.log(`Identifiant invalide : ${id}. En choisir un avec --id.`); return true; }
  const deja = readdirSync(racine).find((c) => peutEtreCategorie(c) && existsSync(join(racine, c, id, 'README.md')));
  if (deja) { console.log(`${deja}/${id} existe déjà.`); return true; }
  const source: Entete['source'] = v.github ? { type: 'github', depot: v.github.replace(/^https:\/\/github\.com\//, '').replace(/\.git$|\/$/g, '') }
    : v.winget ? { type: 'winget', id: v.winget } : v.lien ? { type: 'lien', url: v.lien }
    : { type: ['modeles-3d', 'ressources', 'configurations', 'scripts'].includes(categorie) ? 'fichiers' : 'aucune' };
  if (!existsSync(join(racine, categorie))) console.log(`Nouvelle catégorie : ${infosCategorie(categorie).nom}. Pour lui donner un autre nom : docs/FORMAT.md du projet Babel.`);
  const jour = new Date().toLocaleDateString('sv');
  const dossier = join(racine, categorie, id);
  mkdirSync(join(dossier, 'images'), { recursive: true });
  writeFileSync(join(dossier, 'README.md'), composer({
    titre, resume: v.resume ?? 'À résumer en une phrase', etiquettes: v.etiquettes?.split(',').map((t) => t.trim()).filter(Boolean) ?? [],
    etat: 'actif', source, partage: 'prive', ajoute_le: jour, verifie_le: jour,
  }, modeleGuide(categorie)));
  console.log(`Créé : ${categorie}/${id}/README.md\nLes captures vont dans ${categorie}/${id}/images/ (00-couverture.webp, 01-...). Ensuite : npm run index`);
  return false;
}

async function scan([chemin]: string[]): Promise<boolean> {
  if (!chemin || !existsSync(chemin)) { console.log(AIDE); return true; }
  const { problemes, partiel } = await scanner(resolve(chemin));
  const echec = afficher(problemes);
  console.log(problemes.length ? `\n${problemes.length} point${problemes.length > 1 ? 's' : ''} à regarder.` : 'Rien trouvé.');
  if (partiel) console.log('Au moins un fichier, très gros, n’a été contrôlé qu’en partie.');
  return echec;
}

async function liens(): Promise<boolean> {
  const liste = [...adresses(lireDepot(lister(), lire).catalogue, lire)], morts: string[] = [], inconnus: string[] = [];
  // Les dépôts privés de la même personne répondent « introuvable » au jeton du workflow : ils ne prouvent rien.
  let origine = '';
  try { origine = execFileSync('git', ['remote', 'get-url', 'origin'], { cwd: racine, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }); } catch { /* dossier sans dépôt en ligne */ }
  const moi = `https://github.com/${process.env.GITHUB_REPOSITORY_OWNER ?? /github\.com[/:]([^/]+)\//.exec(origine)?.[1] ?? '?'}/`;
  const file = [...liste];
  await Promise.all(Array.from({ length: 6 }, async () => {
    for (let x = file.shift(); x; x = file.shift()) {
      const [url, fiches] = x, etat = await controler(url, process.env.GITHUB_TOKEN);
      if (etat === 'mort' && !url.startsWith(moi)) morts.push(`- ${url} (${fiches.join(', ')})`);
      else if (etat !== 'bon') inconnus.push(`- ${url} (${fiches.join(', ')})`);
    }
  }));
  console.log(`${liste.length} liens contrôlés, ${morts.length} mort${morts.length > 1 ? 's' : ''}.`);
  if (morts.length) console.log(`\nLiens morts :\n${morts.sort().join('\n')}`);
  if (inconnus.length) console.log(`\nSans réponse claire, à regarder à la main :\n${inconnus.sort().join('\n')}`);
  return morts.length > 0;
}

const [commande, ...reste] = process.argv.slice(2);
const echec = commande === 'verifier' ? verifier() : commande === 'secrets' ? secrets() : commande === 'index' ? index() : commande === 'nouveau' ? nouveau(reste) : commande === 'scanner' ? await scan(reste) : commande === 'liens' ? await liens() : (console.log(AIDE), !!commande);
process.exitCode = echec ? 1 : 0;
