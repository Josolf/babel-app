import { langue, t } from './textes.ts';
import type { Catalogue, Entree, Parcours } from './types.ts';
import { infosCategorie, listeCategories, peutEtreCategorie } from './categories.ts';

export const DEBUT = '<!-- index:debut -->', FIN = '<!-- index:fin -->';

const alphabetique = new Intl.Collator(langue, { sensitivity: 'base', numeric: true });
export const parTitre = <T extends { titre: string; id: string }>(a: T, b: T) => alphabetique.compare(a.titre, b.titre) || (a.id < b.id ? -1 : 1);

export function ranger(catalogue: Catalogue): Catalogue {
  const ordre = listeCategories(catalogue), declarees = Object.entries(catalogue.categories ?? {}).sort(([a], [b]) => (a < b ? -1 : 1));
  return {
    version: 1,
    entrees: [...catalogue.entrees].sort((a, b) => ordre.indexOf(a.categorie) - ordre.indexOf(b.categorie) || parTitre(a, b)),
    parcours: [...catalogue.parcours].sort(parTitre),
    ...(declarees.length ? { categories: Object.fromEntries(declarees) } : {}),
    ...(Object.keys(catalogue.empreintes ?? {}).length ? { empreintes: Object.fromEntries(Object.entries(catalogue.empreintes!).sort(([a], [b]) => (a < b ? -1 : 1))) } : {}),
  };
}

const cellule = (s: string) => s.replace(/\|/g, '\\|').replace(/</g, '&lt;').replace(/\r?\n/g, ' ');

export function nomSource(e: Entree): string {
  const s = e.source;
  if (s.type === 'github') return `[GitHub](https://github.com/${s.depot})`;
  if (s.type === 'winget') return `winget \`${s.id}\`${s.depot ? `, [GitHub](https://github.com/${s.depot})` : ''}`;
  if (s.type === 'lien') return t.index.siteOfficiel(s.url);
  if (s.type === 'fichiers') return t.index.fichiersDansBabel;
  return t.index.aLire;
}

function tableau(entrees: Entree[], base: string): string {
  const lignes = entrees.map((e) => {
    const notes = [e.manques.length ? t.index.aCompleter : '', e.etat === 'en-pause' ? t.index.enPause : ''].filter(Boolean);
    return `| [${cellule(e.titre)}](${base}${e.id}/README.md)${notes.length ? ` *(${notes.join(', ')})*` : ''} | ${cellule(e.resume)} | ${nomSource(e)} |`;
  });
  return [t.index.ficheResumeSource, '|---|---|---|', ...lignes].join('\n');
}

/** Première ligne des pages de catégorie : sert aussi à reconnaître celles qui n'ont plus lieu d'être. */
export const GENERE = '<!-- Page générée par « npm run index » : ne pas la modifier à la main. -->';

function indexGeneral(c: Catalogue): string {
  const visibles = c.entrees.filter((e) => e.etat !== 'archive');
  const completes = visibles.filter((e) => !e.manques.length).length;
  const morceaux = [t.index.ficheDontComplete(visibles.length, completes)];
  morceaux.push('### Rayons', [t.index.rayonQuOnYRange, '|---|---|---|', ...listeCategories(c).map((cat) => {
    const { nom, phrase } = infosCategorie(cat, c), n = visibles.filter((e) => e.categorie === cat).length;
    return `| [${cellule(nom)}](${cat}/README.md) | ${cellule(phrase)} | ${n || t.index.aRemplir} |`;
  })].join('\n'));
  if (c.parcours.length) {
    morceaux.push('### Parcours', c.parcours.map((p) => `- [${p.titre}](parcours/README.md#${ancre(p.titre)}) : ${p.resume}`).join('\n'));
  }
  for (const cat of listeCategories(c)) {
    const ici = visibles.filter((e) => e.categorie === cat);
    if (ici.length) morceaux.push(`### [${infosCategorie(cat, c).nom}](${cat}/README.md)`, tableau(ici, `${cat}/`));
  }
  const archives = c.entrees.filter((e) => e.etat === 'archive');
  if (archives.length) morceaux.push(t.index.archivees, archives.map((e) => `- [${e.titre}](${e.categorie}/${e.id}/README.md)`).join('\n'));
  const etiquettes = new Map<string, Entree[]>();
  for (const e of visibles) for (const t of e.etiquettes) etiquettes.set(t, [...(etiquettes.get(t) ?? []), e]);
  if (etiquettes.size) {
    morceaux.push(t.index.parEtiquette, [...etiquettes].sort(([a], [b]) => alphabetique.compare(a, b))
      .map(([t, es]) => `- \`${t}\` : ${es.map((e) => `[${e.titre}](${e.categorie}/${e.id}/README.md)`).join(', ')}`).join('\n'));
  }
  return morceaux.join('\n\n');
}

function pageCategorie(c: Catalogue, cat: string): string {
  const ici = c.entrees.filter((e) => e.categorie === cat), actives = ici.filter((e) => e.etat !== 'archive'), archives = ici.filter((e) => e.etat === 'archive');
  return [GENERE, `# ${infosCategorie(cat, c).nom}`, t.index.retourAccueilReadmeMd(infosCategorie(cat, c).phrase ? `${infosCategorie(cat, c).phrase}. ` : ''),
    actives.length ? tableau(actives, '') : t.index.aucuneFichePourMoment,
    ...(archives.length ? [t.index.archivees2, tableau(archives, '')] : [])].join('\n\n') + '\n';
}

/** L'ancre que GitHub donne à un titre. */
export const ancre = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').trim().replace(/\s/g, '-');

function pageParcours(c: Catalogue): string {
  const parId = new Map(c.entrees.map((e) => [e.id, e]));
  const morceaux = [GENERE, '# Parcours', t.index.suitesFichesSuivreDansOrdre];
  for (const p of c.parcours) {
    morceaux.push(`## ${p.titre}`, p.resume);
    if (fichierWinget(p, c.entrees)) morceaux.push(t.index.pourInstallerCoupTousLogiciels(p.id),
      '```powershell\nwinget import -i ' + p.id + '.winget.json --accept-package-agreements --accept-source-agreements\n```');
    for (const etape of p.etapes) morceaux.push(`### ${etape.titre}`, etape.fiches.map((id) => {
      const e = parId.get(id);
      return e ? `- [ ] [${e.titre}](../${e.categorie}/${id}/README.md) : ${e.resume}` : `- [ ] ${id}`;
    }).join('\n'));
  }
  return morceaux.join('\n\n') + '\n';
}

/** Les pages de catégorie à contrôler : leur dossier n'est plus une catégorie. */
export const pagesOrphelines = (chemins: Iterable<string>, attendus: ReadonlySet<string>) => [...chemins].filter((c) => /^[^/]+\/README\.md$/.test(c) && peutEtreCategorie(c.split('/')[0]) && !attendus.has(c));

/** Le fichier que « winget import » sait lire. */
export function fichierWinget(p: Parcours, entrees: Entree[]): string | null {
  const parId = new Map(entrees.map((e) => [e.id, e]));
  const paquets = p.etapes.flatMap((e) => e.fiches).flatMap((id) => { const s = parId.get(id)?.source; return s?.type === 'winget' ? [{ PackageIdentifier: s.id }] : []; });
  if (!paquets.length) return null;
  return JSON.stringify({
    $schema: 'https://aka.ms/winget-packages.schema.2.0.json',
    Sources: [{
      Packages: paquets,
      SourceDetails: { Argument: 'https://cdn.winget.microsoft.com/cache', Identifier: 'Microsoft.Winget.Source_8wekyb3d8bbwe', Name: 'winget', Type: 'Microsoft.PreIndexed.Package' },
    }],
  }, null, 2) + '\n';
}

export function remplacerIndex(readme: string, contenu: string): string {
  const a = readme.indexOf(DEBUT), b = readme.indexOf(FIN);
  if (a < 0 || b < a) throw new Error(t.index.readmeMdReperesSontAbsents(DEBUT, FIN));
  return `${readme.slice(0, a + DEBUT.length)}\n\n${contenu}\n\n${readme.slice(b)}`;
}

/** Tous les fichiers générés à partir du catalogue : chemin → contenu. */
export function genererIndex(catalogue: Catalogue, readme: string): Map<string, string> {
  const c = ranger(catalogue);
  const sortie = new Map<string, string>();
  sortie.set('catalogue.json', JSON.stringify(c, null, 1) + '\n');
  sortie.set('README.md', remplacerIndex(readme.replace(/\r\n/g, '\n'), indexGeneral(c)));
  for (const cat of listeCategories(c)) sortie.set(`${cat}/README.md`, pageCategorie(c, cat));
  sortie.set('parcours/README.md', pageParcours(c));
  for (const p of c.parcours) { const w = fichierWinget(p, c.entrees); if (w) sortie.set(`parcours/${p.id}.winget.json`, w); }
  return sortie;
}
