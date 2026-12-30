import { flushSync } from 'react-dom';
import { Bold, Heading2, ImagePlus, List, ListOrdered, type LucideIcon } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { decouper, DEPOT_VALIDE } from '../../../noyau/fiche.ts';
import { modeleGuide } from '../../../noyau/modeles.ts';
import { identifiant } from '../../../noyau/recherche.ts';
import { categorieValide, infosCategorie, listeCategories, sourceProbable } from '../../../noyau/categories.ts';
import { LIMITE_PETIT_FICHIER, type Entete, type FichierRelease, type Probleme, type Source, depotDe } from '../../../noyau/types.ts';
import { useBabel } from '../contexte.tsx';
import { salleDe } from '../../../noyau/salles.ts';
import { ChoixSalle, Entree } from '../pieces/Decor.tsx';
import { aujourdhui, jour, octets } from '../coeur/format.ts';
import { nomSuivant, reduire } from '../coeur/images.ts';
import { Conflit, controler, enregistrer, Refus, type Fiche, type Joint } from '../coeur/operations.ts';
import { demander, souci, Souci, type Choisi, type Paquet } from '../coeur/pont.ts';
import { garantirRelease, nettoyerRelease } from '../coeur/releases.ts';
import { Guide } from '../pieces/Guide.tsx';
import { aller, type Route } from '../route.ts';

interface Brouillon { cle: string; date: number; fiche: Fiche; gros: Choisi[]; relu: boolean; idFixe: boolean }

const vierge = (titre: string, categorie: string | null): Fiche => ({
  id: identifiant(titre), categorie: categorie || 'logiciels', guide: '', images: [], fichiers: [],
  entete: { titre, resume: '', etiquettes: [], etat: 'actif', source: sourceVide(categorie ? sourceProbable(categorie) : 'github'), partage: 'prive', ajoute_le: aujourdhui(), verifie_le: aujourdhui(), voir_aussi: [] },
});
const SOURCES: Record<Source['type'], { nom: string; aide: string }> = {
  github: { nom: 'Un dépôt GitHub', aide: "Rien n'est copié : la fiche affiche le README du dépôt et propose sa dernière version." },
  winget: { nom: 'Un logiciel Windows', aide: "S'installe en un clic avec winget." },
  lien: { nom: 'Un site web', aide: 'La fiche mène à la page officielle.' },
  fichiers: { nom: 'Mes fichiers', aide: "Les fichiers sont gardés dans l'archive." },
  aucune: { nom: 'Juste du texte', aide: 'Une procédure, un tuto, une liste, une idée : tout est écrit dans la fiche.' },
};
/** Le rayon proposé quand on change d'origine sans en avoir choisi un. */
const RAYON: Record<Source['type'], string> = { github: 'logiciels', winget: 'logiciels', lien: 'sites', fichiers: 'ressources', aucune: 'procedures' };
const sourceVide = (t: Source['type']): Source => t === 'github' ? { type: t, depot: '' } : t === 'winget' ? { type: t, id: '' } : t === 'lien' ? { type: t, url: '' } : { type: t };

export function Edition({ route }: { route: Route }) {
  const { etat, pont, connexion, avis } = useBabel();
  const modifier = route.page === 'modifier', cle = modifier ? route.id : 'nouveau';
  const [depart, setDepart] = useState<Brouillon | null>(null);
  const [reprise, setReprise] = useState<Brouillon | null>(null);
  const [erreur, setErreur] = useState('');
  const etatInitial = useRef(etat!);

  const neuf = useCallback(async (): Promise<Brouillon> => {
    if (!modifier) return { cle, date: 0, fiche: vierge(route.q.get('titre') ?? '', listeCategories(etatInitial.current.catalogue).find((c) => c === route.q.get('categorie')) ?? null), gros: [], relu: false, idFixe: false };
    const { arbre, catalogue } = etatInitial.current;
    const e = catalogue.entrees.find((x) => x.id === route.id);
    const n = e && arbre.get(`${e.categorie}/${e.id}/README.md`);
    if (!e || !n) throw new Souci('introuvable', "Cette fiche n'est pas dans l'archive.");
    const { donnees, guide } = decouper(await pont.texte(n.sha, connexion.depot));
    const joints = (d: string): Joint[] => [...arbre].filter(([c]) => c.startsWith(`${e.categorie}/${e.id}/${d}/`)).map(([c, x]) => ({ nom: c.slice(`${e.categorie}/${e.id}/${d}/`.length), taille: x.taille, sha: x.sha }));
    const { titre, resume, etiquettes, etat, source, partage, licence, ajoute_le, verifie_le, voir_aussi, salle } = e;
    void donnees;
    const entete: Entete = { titre, resume, etiquettes, etat, source, partage, voir_aussi, ...(licence ? { licence } : {}), ...(ajoute_le ? { ajoute_le } : {}), ...(verifie_le ? { verifie_le } : {}), ...(salle ? { salle } : {}) };
    return { cle, date: 0, fiche: { id: e.id, categorie: e.categorie, entete, guide, images: joints('images'), fichiers: joints('fichiers'), depart: { categorie: e.categorie, sha: n.sha } }, gros: [], relu: false, idFixe: true };
  }, [cle, modifier, route.id, pont, connexion.depot]); // eslint-disable-line

  useEffect(() => {
    let vivant = true;
    void (async () => {
      try {
        const [n, l] = await Promise.all([neuf(), pont.brouillons()]);
        if (!vivant) return;
        const b = (l as Brouillon[]).find((x) => x.cle === cle);
        if (b) setReprise(b);
        setDepart(n);
      } catch (x) { if (vivant) setErreur(souci(x).message); }
    })();
    return () => { vivant = false; };
  }, [neuf, pont, cle]);

  if (erreur) return <main className="vide"><h1>Impossible d'ouvrir cette fiche</h1><p>{erreur}</p><a className="bouton" href="#/">Retour à l'accueil</a></main>;
  if (!depart) return <main className="vide"><p role="status">Ouverture…</p></main>;
  if (reprise) return (
    <main className="vide">
      <h1>Un brouillon t'attend</h1>
      <p>« {reprise.fiche.entete.titre || 'Sans titre'} », enregistré le {jour(reprise.date)}.</p>
      <div className="actions centre">
        <button type="button" className="bouton fort" onClick={() => { setDepart(reprise); setReprise(null); }}>Reprendre le brouillon</button>
        <button type="button" className="bouton" onClick={() => { void pont.brouillonSupprimer(cle).catch((x) => avis(souci(x).message, 'erreur')); setReprise(null); }}>Le jeter et repartir de zéro</button>
      </div>
    </main>
  );
  return <Formulaire key={cle} depart={depart} modifier={modifier} />;
}

function Formulaire({ depart, modifier }: { depart: Brouillon; modifier: boolean }) {
  const { etat, pont, connexion, avis, appliquer, avancements, rafraichir } = useBabel();
  const [b, setB] = useState(depart);
  const [apercu, setApercu] = useState(false);
  const [occupe, setOccupe] = useState('');
  const [erreur, setErreur] = useState('');
  const [problemes, setProblemes] = useState<Probleme[]>([]);
  const [conflit, setConflit] = useState<Conflit | null>(null);
  const [adresse, setAdresse] = useState('');
  const [paquets, setPaquets] = useState<Paquet[] | null>(null);
  const [filtre, setFiltre] = useState('');
  const [etiquettes, setEtiquettes] = useState(depart.fiche.entete.etiquettes.join(', '));
  const zone = useRef<HTMLTextAreaElement>(null), choix = useRef<HTMLInputElement>(null), choixDansTexte = useRef<HTMLInputElement>(null);
  const touche = useRef(false), fini = useRef(false);
  const f = b.fiche, h = f.entete, s = h.source, catalogue = etat!.catalogue;

  const majB = useCallback((g: (x: Brouillon) => Brouillon) => { touche.current = true; setB(g); }, []);
  const maj = useCallback((x: Partial<Fiche>) => majB((y) => ({ ...y, fiche: { ...y.fiche, ...x } })), [majB]);
  const majEntete = useCallback((x: Partial<Entete>) => majB((y) => { const e = { ...y.fiche.entete, ...x }; return { ...y, fiche: { ...y.fiche, entete: e, id: y.idFixe ? y.fiche.id : identifiant(e.titre) } }; }), [majB]);

  // Brouillon enregistré tout seul, un instant après la dernière frappe.
  useEffect(() => {
    if (!touche.current) return;
    const t = setTimeout(() => { if (!fini.current) void pont.brouillonEcrire(b.cle, { ...b, date: Date.now() }).catch((x) => setErreur(`Le brouillon n'a pas pu être enregistré. ${souci(x).message}`)); }, 700);
    return () => clearTimeout(t);
  }, [b, pont]);

  const doublon = useMemo(() => catalogue.entrees.find((e) => e.id !== (modifier ? f.id : '') && (
    (s.type === 'github' && e.source.type === 'github' && s.depot.toLowerCase() === e.source.depot.toLowerCase()) || (s.type === 'winget' && e.source.type === 'winget' && s.id.toLowerCase() === e.source.id.toLowerCase()))), [catalogue, s, modifier, f.id]);

  async function lireGithub() {
    const depot = adresse.trim().replace(/^(?:https?:\/\/)?(?:www\.)?github\.com\//i, '').split(/[?#]/)[0]!.split('/').slice(0, 2).join('/').replace(/\.git$/, '');
    if (!DEPOT_VALIDE.test(depot)) return setErreur("Cette adresse n'est pas celle d'un dépôt GitHub. Exemple : https://github.com/auteur/projet");
    setErreur(''); setOccupe('github');
    try {
      const r = (await demander(pont, 'GET', `repos/${depot}`)).corps;
      const mien = r.full_name.split('/')[0].toLowerCase() === connexion.depot.split('/')[0]!.toLowerCase();
      const spdx = r.license?.spdx_id && r.license.spdx_id !== 'NOASSERTION' ? r.license.spdx_id as string : '';
      const nom = (r.name as string).replace(/[-_]+/g, ' ').replace(/^./, (c) => c.toUpperCase());
      const etq = [...new Set([...h.etiquettes, ...(r.topics ?? []) as string[]])].slice(0, 8);
      majEntete({ source: { type: 'github', depot: r.full_name }, titre: h.titre || nom, resume: h.resume || String(r.description ?? '').slice(0, 200), etiquettes: etq, ...(spdx && !h.licence ? { licence: spdx } : {}) });
      setEtiquettes(etq.join(', '));
      if (!modifier && mien) maj({ categorie: 'mes-outils' });
    } catch (x) { setErreur(souci(x).message); } finally { setOccupe(''); }
  }
  async function listerPaquets() {
    setOccupe('winget'); setErreur('');
    try { setPaquets(await pont.wingetInstalles()); } catch (x) { setErreur(souci(x).message); } finally { setOccupe(''); }
  }
  const choisirPaquet = (p: Paquet) => { majEntete({ source: { type: 'winget', id: p.id }, titre: h.titre || p.nom.replace(/\s*\((?:x64|x86|64-bit|User|Machine)[^)]*\)/gi, '').replace(/\s+v?\d+(\.\d+)+.*$/, '').trim() }); setPaquets(null); };

  const ajouterImages = useCallback(async (l: Blob[], inserer: boolean) => {
    setErreur('');
    for (const x of l) {
      try {
        const r = await reduire(x);
        const brut = x instanceof File ? x.name.replace(/\.[^.]+$/, '') : '';
        // Un collage arrive toujours sous le nom « image ».
        const base = /^(image|capture d.écran.*|screenshot.*|clipboard.*|)$/i.test(brut) ? 'capture' : identifiant(brut).slice(0, 40);
        majB((y) => {
          const nom = nomSuivant(y.fiche.images, base);
          const z = zone.current, p = z?.selectionStart ?? y.fiche.guide.length;
          const guide = inserer ? `${y.fiche.guide.slice(0, p).replace(/\s*$/, '')}\n\n![](images/${nom})\n\n${y.fiche.guide.slice(p).replace(/^\s*/, '')}`.replace(/^\n+/, '') : y.fiche.guide;
          return { ...y, relu: false, fiche: { ...y.fiche, guide, images: [...y.fiche.images, { nom, taille: r.taille, base64: r.base64 }] } };
        });
      } catch (e) { setErreur(souci(e).message); }
    }
  }, [majB]);
  const imagesDe = (d: DataTransfer) => [...d.files].filter((x) => x.type.startsWith('image/'));

  /** Remplace une partie du texte et remet le curseur au bon endroit. */
  const remplacer = (de: number, a: number, texte: string, debut: number, fin = debut) => {
    flushSync(() => maj({ guide: f.guide.slice(0, de) + texte + f.guide.slice(a) }));
    zone.current?.focus(); zone.current?.setSelectionRange(debut, fin);
  };
  const formerLignes = (g: (l: string, n: number) => string) => {
    const z = zone.current; if (!z) return;
    const t = f.guide, de = t.lastIndexOf('\n', z.selectionStart - 1) + 1, suite = t.indexOf('\n', z.selectionEnd), a = suite < 0 ? t.length : suite;
    // Une étape continue la numérotation de la ligne d'avant.
    const n = Number(/(?:^|\n)(\d+)\. [^\n]*\n$/.exec(t.slice(0, de))?.[1] ?? 0) + 1, neuf = t.slice(de, a).split('\n').map((l, i) => g(l, n + i)).join('\n');
    remplacer(de, a, neuf, de + neuf.length);
  };
  const mettreEnGras = () => {
    const z = zone.current; if (!z) return;
    const [de, a] = [z.selectionStart, z.selectionEnd], mot = f.guide.slice(de, a) || 'texte';
    remplacer(de, a, `**${mot}**`, de + 2, de + 2 + mot.length);
  };

  const legendeDe = (nom: string) => new RegExp(`!\\[([^\\]]*)\\]\\(images/${nom.replace(/[.]/g, '\\.')}\\)`).exec(f.guide)?.[1];
  const legender = (nom: string, texte: string) => {
    const t = texte.replace(/[[\]\n]/g, '');
    const m = new RegExp(`!\\[[^\\]]*\\]\\(images/${nom.replace(/[.]/g, '\\.')}\\)`);
    maj({ guide: m.test(f.guide) ? f.guide.replace(m, () => `![${t}](images/${nom})`) : `${f.guide.trimEnd()}\n\n![${t}](images/${nom})\n` });
  };
  const retirerImage = (nom: string) => majB((y) => ({ ...y, fiche: { ...y.fiche, images: y.fiche.images.filter((i) => i.nom !== nom), guide: y.fiche.guide.replace(new RegExp(`\\n*!\\[[^\\]]*\\]\\(images/${nom.replace(/[.]/g, '\\.')}\\)`, 'g'), '') } }));
  const couverture = (nom: string) => majB((y) => {
    // La couverture est l'image « 00- » ; l'ancienne reprend un numéro ordinaire.
    const renommer = (l: Joint[], de: string, vers: string) => l.map((i) => (i.nom === de ? { ...i, nom: vers } : i));
    let { images, guide } = y.fiche;
    const ancienne = images.find((i) => i.nom.startsWith('00-')), change = (de: string, vers: string) => { images = renommer(images, de, vers); guide = guide.split(`(images/${de})`).join(`(images/${vers})`); };
    const ext = nom.split('.').pop()!;
    if (ancienne) change(ancienne.nom, nomSuivant(images, 'capture').replace(/webp$/, ancienne.nom.split('.').pop()!));
    change(nom, `00-couverture.${ext}`);
    return { ...y, fiche: { ...y.fiche, images, guide } };
  });
  const urlImage = useCallback((nom: string) => { const i = f.images.find((x) => x.nom === nom); return !i ? null : i.sha ? pont.urlImage(i.sha, i.nom) : `data:image/webp;base64,${i.base64}`; }, [f.images, pont]);

  async function ajouterFichiers() {
    setErreur('');
    try {
      for (const c of await pont.choisirFichiers()) {
        if (c.taille > LIMITE_PETIT_FICHIER) majB((y) => ({ ...y, gros: [...y.gros.filter((g) => g.chemin !== c.chemin), c] }));
        else { const base64 = await pont.lireChoisi(c.chemin); majB((y) => ({ ...y, fiche: { ...y.fiche, fichiers: [...y.fiche.fichiers.filter((x) => x.nom !== c.nom), { nom: c.nom, taille: c.taille, base64 }] } })); }
      }
    } catch (x) { if (souci(x).genre !== 'annule') setErreur(souci(x).message); }
  }

  const relecture = useMemo(() => controler(f, catalogue), [f, catalogue]);
  const nouvelles = f.images.some((i) => i.base64);
  const manque = s.type === 'github' && !s.depot ? "Donner l'adresse du dépôt GitHub, ou choisir une autre origine." : s.type === 'winget' && !s.id ? "Donner l'identifiant winget du logiciel." : s.type === 'lien' && !/^https:\/\/[^/\s]+\.\S+$/.test(s.url) ? "Donner l'adresse du site, en https://."
    : f.nouvelleCategorie && !categorieValide(f.categorie) ? (f.categorie ? 'Ce nom de catégorie est déjà pris par un dossier de Babel. En choisir un autre.' : 'Donner un nom à la nouvelle catégorie.') : !h.titre.trim() ? 'Donner un nom à la fiche.' : !h.resume.trim() ? 'Écrire le résumé.' : h.resume.length > 200 ? 'Raccourcir le résumé à 200 caractères.' : nouvelles && !b.relu ? 'Relire les captures, puis cocher la case.' : '';

  async function publierFiche(base = b) {
    setErreur(''); setProblemes([]); setConflit(null); setOccupe('publier');
    let actuel = base;
    try {
      const { depot } = connexion, tag = base.fiche.id;
      const avant = controler(base.fiche, catalogue);
      const fautes = avant.problemes.filter((p) => p.niveau === 'erreur');
      if (fautes.length) throw new Refus(fautes);
      const etaitFichiers = !!catalogue.entrees.find((e) => e.id === tag && e.source.type === 'fichiers' && e.source.fichiers?.length);
      if (base.fiche.entete.source.type === 'fichiers') for (const g of base.gros) {
        const deja = (actuel.fiche.entete.source as { fichiers?: FichierRelease[] }).fichiers ?? [];
        const r = await garantirRelease(pont, depot, tag, base.fiche.entete.titre, base.fiche.entete.resume);
        // Un nom déjà pris par une version publiée n'est jamais écrasé : le nouveau fichier reçoit un numéro.
        const pris = new Set(r.assets.map((a) => a.name.toLowerCase())), point = g.nom.lastIndexOf('.'), [racine, ext] = point > 0 ? [g.nom.slice(0, point), g.nom.slice(point)] : [g.nom, ''];
        let nom = g.nom.replace(/ /g, '-');
        for (let n = 2; pris.has(nom.toLowerCase()); n++) nom = `${racine.replace(/ /g, '-')}-${n}${ext}`;
        const x = await pont.envoyer({ id: 'publication', release: r.id, chemin: g.chemin, nom, partage: false });
        const source: Source = { type: 'fichiers', fichiers: [...deja, { nom: x.nom, release: tag, taille: x.taille, sha256: x.sha256 }] };
        actuel = { ...actuel, gros: actuel.gros.filter((y) => y.chemin !== g.chemin), fiche: { ...actuel.fiche, entete: { ...actuel.fiche.entete, source } } };
        majB(() => actuel);
      }
      const i = await enregistrer(pont, depot, actuel.fiche);
      fini.current = true;
      await pont.brouillonSupprimer(b.cle).catch(() => {});
      const src = actuel.fiche.entete.source;
      if (etaitFichiers || (src.type === 'fichiers' && src.fichiers?.length)) await nettoyerRelease(pont, depot, tag, src.type === 'fichiers' ? src.fichiers ?? [] : []).catch(() => {});
      appliquer(i);
      avis(!i ? "Rien n'a changé." : modifier ? 'Modifications publiées.' : 'Fiche publiée.');
      aller(`fiche/${tag}`);
    } catch (x) {
      if (x instanceof Conflit) setConflit(x);
      else if (x instanceof Refus) setProblemes(x.problemes);
      else setErreur(souci(x).message);
    } finally { setOccupe(''); }
  }
  async function abandonner() { fini.current = true; await pont.brouillonSupprimer(b.cle).catch(() => {}); aller(modifier ? `fiche/${f.id}` : ''); }

  const envoi = avancements.publication, parcoursActuel = f.parcours !== undefined ? f.parcours : catalogue.parcours.flatMap((p) => p.etapes.filter((e) => e.fiches.includes(f.id)).map((e) => ({ id: p.id, etape: e.titre })))[0] ?? null;
  const vide = !f.guide.replace(/<!--[\s\S]*?-->/g, '').replace(/^#.*$/gm, '').trim();

  return (
    <main className="edition" onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) e.preventDefault(); }} onDrop={(e) => { e.preventDefault(); const l = imagesDe(e.dataTransfer); if (l.length) void ajouterImages(l, false); else setErreur('Seules les images se déposent ici. Pour un autre fichier, utiliser « Ajouter des fichiers ».'); }}>
      <Entree salle={salleDe({ ...h, categorie: f.categorie })}><h1>{modifier ? `Modifier ${depart.fiche.entete.titre}` : 'Nouvelle fiche'}</h1></Entree>
      <fieldset disabled={occupe === 'publier'}>
        <section>
          <h2>Qu'est-ce que je garde ?</h2>
          <div className="sources" role="radiogroup" aria-label="Origine">
            {(Object.keys(SOURCES) as Source['type'][]).map((t) => <label key={t}><input type="radio" name="source" checked={s.type === t} onChange={() => { majEntete({ source: sourceVide(t) }); setPaquets(null); if (!modifier && f.categorie === RAYON[s.type]) maj({ categorie: RAYON[t] }); }} /><span>{SOURCES[t].nom}</span></label>)}
          </div>
          <p className="aide">{SOURCES[s.type].aide}</p>
          {s.type === 'github' && <form className="ligne" onSubmit={(e) => { e.preventDefault(); void lireGithub(); }}>
            <label>Adresse du dépôt <input value={adresse} placeholder={s.depot ? `https://github.com/${s.depot}` : 'https://github.com/auteur/projet'} onChange={(e) => setAdresse(e.target.value)} autoFocus={!modifier} /></label>
            <button type="submit" className="bouton" disabled={!adresse.trim() || !!occupe}>{occupe === 'github' ? 'Lecture…' : 'Remplir la fiche'}</button>
          </form>}
          {s.type === 'github' && s.depot && <p className="aide">Dépôt choisi : <strong>{s.depot}</strong></p>}
          {s.type === 'winget' && <>
            <div className="ligne">
              <label>Identifiant winget <input value={s.id} placeholder="7zip.7zip" onChange={(e) => majEntete({ source: { ...s, id: e.target.value.trim() } })} /></label>
              {!pont.telephone && <button type="button" className="bouton" disabled={!!occupe} onClick={() => void listerPaquets()}>{occupe === 'winget' ? 'Lecture…' : 'Choisir parmi mes logiciels'}</button>}
            </div>
            {paquets && <div className="paquets"><label>Filtrer <input value={filtre} onChange={(e) => setFiltre(e.target.value)} autoFocus /></label><ul>{paquets.filter((p) => `${p.nom} ${p.id}`.toLowerCase().includes(filtre.toLowerCase())).slice(0, 60).map((p) => <li key={p.id}><button type="button" onClick={() => choisirPaquet(p)}><strong>{p.nom}</strong><span>{p.id}</span></button></li>)}</ul></div>}
            <label>Site officiel (facultatif) <input value={s.lien ?? ''} placeholder="https://" onChange={(e) => { const { lien: _, ...reste } = s; const v = e.target.value.trim(); majEntete({ source: v ? { ...reste, lien: v } : reste }); }} /></label>
            <label>Dépôt GitHub du projet (facultatif) <input value={s.depot ?? ''} placeholder="auteur/projet" onChange={(e) => { const { depot: _, ...reste } = s; const v = e.target.value.trim().replace(/^https:\/\/github\.com\//, '').replace(/(\.git|\/)$/, ''); majEntete({ source: v ? { ...reste, depot: v } : reste }); }} /><small>Son README servira de guide.</small></label>
          </>}
          {s.type === 'lien' && <>
            <label>Adresse du site <input value={s.url} placeholder="https://" onChange={(e) => majEntete({ source: { ...s, url: e.target.value.trim() } })} /></label>
            <label>Dépôt GitHub du projet (facultatif) <input value={s.depot ?? ''} placeholder="auteur/projet" onChange={(e) => { const { depot: _, ...reste } = s; const v = e.target.value.trim().replace(/^https:\/\/github\.com\//, '').replace(/(\.git|\/)$/, ''); majEntete({ source: v ? { ...reste, depot: v } : reste }); }} /><small>Son README servira de guide.</small></label>
          </>}
          {doublon && <p className="attention">Déjà dans l'archive : <a href={`#/fiche/${doublon.id}`}>{doublon.titre}</a>.</p>}
        </section>

        <section className="champs">
          <h2>Présentation</h2>
          <label className="large">Nom <input value={h.titre} onChange={(e) => majEntete({ titre: e.target.value })} /></label>
          <label className="large">Résumé en une phrase <input value={h.resume} onChange={(e) => majEntete({ resume: e.target.value })} aria-describedby="compte" /><small id="compte" className={h.resume.length > 200 ? 'trop' : ''}>{h.resume.length} sur 200</small></label>
          <label>Catégorie <select value={f.nouvelleCategorie ? '+' : f.categorie} onChange={(e) => (e.target.value === '+' ? maj({ categorie: '', nouvelleCategorie: { nom: '', phrase: '' } }) : maj({ categorie: e.target.value, nouvelleCategorie: undefined }))}>{listeCategories(catalogue).map((c) => <option key={c} value={c}>{infosCategorie(c, catalogue).nom}</option>)}<option value="+">Nouvelle catégorie…</option></select></label>
          {f.nouvelleCategorie && <div className="champs large">
            <label>Nom de la catégorie <input value={f.nouvelleCategorie.nom} placeholder="Jeux vidéo" onChange={(e) => maj({ categorie: identifiant(e.target.value), nouvelleCategorie: { ...f.nouvelleCategorie!, nom: e.target.value } })} autoFocus /></label>
            <label>Ce qu'elle contient (facultatif) <input value={f.nouvelleCategorie.phrase} onChange={(e) => maj({ nouvelleCategorie: { ...f.nouvelleCategorie!, phrase: e.target.value } })} /></label>
          </div>}
          <label>Étiquettes, séparées par des virgules <input value={etiquettes} list="etiquettes-connues" onChange={(e) => { setEtiquettes(e.target.value); majEntete({ etiquettes: [...new Set(e.target.value.split(',').map((x) => x.trim()).filter(Boolean))] }); }} /></label>
          <details className="large"><summary>Plus de détails</summary><div className="champs">
            <label>Parcours <select value={parcoursActuel ? `${parcoursActuel.id}\n${parcoursActuel.etape}` : ''} onChange={(e) => { const [id, etape] = e.target.value.split('\n'); maj({ parcours: id && etape ? { id, etape } : null }); }}><option value="">Aucun</option>{catalogue.parcours.map((p) => <optgroup key={p.id} label={p.titre}>{p.etapes.map((e) => <option key={e.titre} value={`${p.id}\n${e.titre}`}>{e.titre}</option>)}</optgroup>)}</select></label>
            <label>État <select value={h.etat} onChange={(e) => majEntete({ etat: e.target.value as Entete['etat'] })}><option value="actif">En service</option><option value="en-pause">En pause</option><option value="archive">Archivé</option></select></label>
            <label>Partage <select value={h.partage} onChange={(e) => majEntete({ partage: e.target.value as Entete['partage'] })}><option value="prive">Pour moi</option><option value="partageable">Peut être partagé</option></select></label>
            <label>Licence <input value={h.licence ?? ''} onChange={(e) => majEntete({ licence: e.target.value })} /></label>
            <label>Vérifié le <input type="date" value={h.verifie_le ?? ''} onChange={(e) => majEntete({ verifie_le: e.target.value })} /></label>
            <label>Voir aussi <select value="" onChange={(e) => { if (e.target.value) majEntete({ voir_aussi: [...h.voir_aussi, e.target.value] }); }}><option value="">Ajouter une fiche…</option>{catalogue.entrees.filter((e) => e.id !== f.id && !h.voir_aussi.includes(e.id)).map((e) => <option key={e.id} value={e.id}>{e.titre}</option>)}</select></label>
            {h.voir_aussi.length > 0 && <p className="etiquettes large">{h.voir_aussi.map((v) => <button type="button" key={v} aria-label={`Retirer ${v}`} onClick={() => majEntete({ voir_aussi: h.voir_aussi.filter((x) => x !== v) })}>{catalogue.entrees.find((e) => e.id === v)?.titre ?? v} ×</button>)}</p>}
            <ChoixSalle valeur={h.salle} auto={salleDe({ ...h, categorie: f.categorie, salle: undefined })} change={(salle) => majEntete({ salle })} />
          </div></details>
        </section>

        <section>
          <h2>{depotDe(s) ? 'Mes notes (facultatif)' : 'Texte'}</h2>
          <p className="aide">{depotDe(s) ? "Le README du dépôt s'affiche déjà. Ajouter ici ce qui m'est propre : réglages, sauvegardes, pièges." : pont.telephone ? 'Les boutons mettent en forme la ligne du curseur.' : 'Coller une capture avec Ctrl+V la place à l\'endroit du curseur.'}</p>
          <div className="onglets">
            <button type="button" aria-pressed={!apercu} onClick={() => setApercu(false)}>Écrire</button><button type="button" aria-pressed={apercu} onClick={() => setApercu(true)}>Aperçu</button>
            {vide && !depotDe(s) && <button type="button" className="texte" onClick={() => { maj({ guide: modeleGuide(f.categorie) }); setApercu(false); }}>Partir du modèle « {f.nouvelleCategorie?.nom || infosCategorie(f.categorie, catalogue).nom} »</button>}
          </div>
          {!apercu && <div className="mise-en-forme" role="toolbar" aria-label="Mise en forme">
            {([['Titre', Heading2, (l) => (l.startsWith('## ') ? l.slice(3) : `## ${l.replace(/^#+ /, '')}`)], ['Puce', List, (l) => (l.startsWith('- ') ? l.slice(2) : `- ${l.replace(/^\d+\. /, '')}`)], ['Étape', ListOrdered, (l, n) => (/^\d+\. /.test(l) ? l.replace(/^\d+\. /, '') : `${n}. ${l.replace(/^- /, '')}`)]] as [string, LucideIcon, (l: string, n: number) => string][]).map(([nom, I, g]) =>
              <button key={nom} type="button" onPointerDown={(e) => e.preventDefault()} onClick={() => formerLignes(g)}><I aria-hidden="true" />{nom}</button>)}
            <button type="button" onPointerDown={(e) => e.preventDefault()} onClick={mettreEnGras}><Bold aria-hidden="true" />Gras</button>
            <button type="button" onPointerDown={(e) => e.preventDefault()} onClick={() => choixDansTexte.current?.click()}><ImagePlus aria-hidden="true" />Image</button>
            <input ref={choixDansTexte} type="file" accept="image/*" multiple hidden aria-label="Image à placer dans le texte" onChange={(e) => { void ajouterImages([...e.target.files ?? []], true); e.target.value = ''; }} />
          </div>}
          {apercu ? <div className="apercu">{vide && !f.images.length ? <p>Rien à montrer pour le moment.</p> : <Guide texte={f.guide} prefixe="a-" image={(x) => urlImage(decodeURIComponent(x).replace(/^(\.\/)?images\//, ''))} lien={(l) => { if (/^https?:/.test(l)) void pont.ouvrir(l); }} />}</div>
            : <textarea ref={zone} value={f.guide} aria-label="Texte du guide" spellCheck onChange={(e) => maj({ guide: e.target.value })} onPaste={(e) => { const l = imagesDe(e.clipboardData); if (l.length) { e.preventDefault(); void ajouterImages(l, true); } }} />}
        </section>

        <section>
          <h2>Images</h2>
          <input ref={choix} type="file" accept="image/*" multiple hidden onChange={(e) => { void ajouterImages([...e.target.files ?? []], false); e.target.value = ''; }} />
          {f.images.length > 0 && <ul className="captures">{f.images.map((i) => (
            <li key={i.nom}>
              <img src={urlImage(i.nom) ?? ''} alt={legendeDe(i.nom) || i.nom} />
              {i.nom.startsWith('00-') ? <p>Couverture</p> : <input aria-label={`Légende de ${i.nom}`} placeholder="Légende" value={legendeDe(i.nom) ?? ''} onChange={(e) => legender(i.nom, e.target.value)} />}
              <div>{!i.nom.startsWith('00-') && <button type="button" className="texte" onClick={() => couverture(i.nom)}>En couverture</button>}<button type="button" className="texte" onClick={() => retirerImage(i.nom)} aria-label={`Retirer ${i.nom}`}>Retirer</button></div>
            </li>))}</ul>}
          <button type="button" className="bouton" onClick={() => choix.current?.click()}>Ajouter des images</button>
        </section>

        {(s.type === 'fichiers' || f.fichiers.length > 0 || !['logiciels', 'mes-outils', 'sites'].includes(f.categorie)) && <section>
          <h2>Fichiers</h2>
          <ul className="fichiers">
            {s.type === 'fichiers' && s.fichiers?.map((x) => <li key={x.nom}><span className="fichier-nom">{x.nom}</span><span className="fichier-taille">{octets(x.taille)}</span><button type="button" className="bouton petit" onClick={() => majEntete({ source: { type: 'fichiers', fichiers: s.fichiers!.filter((y) => y.nom !== x.nom) } })}>Retirer</button></li>)}
            {f.fichiers.map((x) => <li key={x.nom}><span className="fichier-nom">{x.nom}</span><span className="fichier-taille">{octets(x.taille)}</span><button type="button" className="bouton petit" onClick={() => maj({ fichiers: f.fichiers.filter((y) => y.nom !== x.nom) })}>Retirer</button></li>)}
            {b.gros.map((x) => <li key={x.chemin}><span className="fichier-nom">{x.nom}</span><span className="fichier-taille">{octets(x.taille)}, envoyé à la publication</span><button type="button" className="bouton petit" onClick={() => majB((y) => ({ ...y, gros: y.gros.filter((g) => g.chemin !== x.chemin) }))}>Retirer</button></li>)}
          </ul>
          {b.gros.length > 0 && s.type !== 'fichiers' && <p className="attention">Un fichier de plus de 5 Mo demande l'origine « Mes fichiers ». Il ne sera pas envoyé sinon.</p>}
          <button type="button" className="bouton" onClick={() => void ajouterFichiers()}>Ajouter des fichiers</button>
        </section>}
      </fieldset>

      <footer className="publier">
        {conflit && <div className="conflit" role="alert">
          <p><strong>Cette fiche a changé ailleurs pendant la modification.</strong> Choisir la version à garder.</p>
          <div className="deux"><div><h3>La mienne</h3><pre>{relecture.texte}</pre></div><div><h3>Celle de GitHub</h3><pre>{conflit.leur}</pre></div></div>
          <div className="actions"><button type="button" className="bouton" onClick={() => { const n = { ...b, fiche: { ...f, depart: { categorie: f.depart!.categorie, sha: conflit.sha } } }; majB(() => n); void publierFiche(n); }}>Publier la mienne</button><button type="button" className="bouton" onClick={() => void abandonner().then(rafraichir)}>Garder celle de GitHub</button></div>
        </div>}
        {problemes.length > 0 && <ul className="problemes" role="alert">{problemes.map((p, i) => <li key={i} className={p.niveau}>{p.message}{p.ligne ? ` (ligne ${p.ligne})` : ''}</li>)}</ul>}
        {!problemes.length && relecture.problemes.some((p) => p.niveau === 'attention') && <ul className="problemes">{relecture.problemes.filter((p) => p.niveau === 'attention').slice(0, 5).map((p, i) => <li key={i} className="attention">{p.message}{p.ligne ? ` (ligne ${p.ligne})` : ''}</li>)}</ul>}
        {erreur && <p className="erreur" role="alert">{erreur}</p>}
        {nouvelles && <label className="case"><input type="checkbox" checked={b.relu} onChange={(e) => majB((y) => ({ ...y, relu: e.target.checked }))} /> J'ai relu les captures : aucun mot de passe, aucune donnée personnelle</label>}
        <div className="actions">
          <button type="button" className="bouton fort" disabled={!!manque || !!occupe} onClick={() => void publierFiche()}>{occupe === 'publier' ? (envoi ? `Envoi, ${octets(envoi.recu)}${envoi.total ? ` sur ${octets(envoi.total)}` : ''}` : 'Publication…') : modifier ? 'Publier les modifications' : 'Publier la fiche'}</button>
          {envoi && <button type="button" className="bouton" onClick={() => void pont.annuler('publication')}>Annuler l'envoi</button>}
          <button type="button" className="bouton" disabled={!!occupe} onClick={() => void abandonner()}>Abandonner</button>
          <p>{manque || (relecture.entree?.manques.length ? `Publiable. Restera à compléter : ${relecture.entree.manques.join(', ')}.` : 'Brouillon enregistré au fur et à mesure.')}</p>
        </div>
      </footer>
    </main>
  );
}
