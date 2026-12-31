import { t } from '../../../noyau/textes.ts';
import { flushSync } from 'react-dom';
import { Bold, Heading2, ImagePlus, List, ListOrdered, type LucideIcon } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { decoder, DEPOT_VALIDE } from '../../../noyau/fiche.ts';
import { modeleGuide } from '../../../noyau/modeles.ts';
import { identifiant } from '../../../noyau/recherche.ts';
import { categorieValide, infosCategorie, listeCategories, parentDe, sourceProbable } from '../../../noyau/categories.ts';
import { LIMITE_PETIT_FICHIER, type Entete, type FichierRelease, type Probleme, type Source, depotDe } from '../../../noyau/types.ts';
import { examiner, memoire, nettoyerImage } from '../../../noyau/examiner.ts';
import { useBabel } from '../contexte.tsx';
import { salleDe } from '../../../noyau/salles.ts';
import { ChoixSalle, Entree } from '../pieces/Decor.tsx';
import { aujourdhui, jour, octets } from '../coeur/format.ts';
import { suivreSaisie } from '../coeur/brouillons.ts';
import { depuisBase64, nomSuivant, reduire, versBase64 } from '../coeur/images.ts';
import { lecteurDe } from '../coeur/lecteur.ts';
import { Conflit, controler, Refus, type Fiche, type Joint } from '../coeur/operations.ts';
import { demander, souci, Souci, type Choisi, type Paquet } from '../coeur/pont.ts';
import { garantirRelease, nettoyerRelease } from '../coeur/releases.ts';
import { EditerEtapes } from '../pieces/Etapes.tsx';
import { Guide } from '../pieces/Guide.tsx';
import { nomDecale } from '../pieces/Rayons.tsx';
import { aller, type Route } from '../route.ts';

/** Ce qu'un fichier ajouté révèle, par nom de fichier. */
type Constats = Record<string, { messages: string[]; image: boolean }>;
interface Brouillon { constats?: Constats; garde?: boolean; cle: string; date: number; fiche: Fiche; gros: Choisi[]; relu: boolean; idFixe: boolean }

const vierge = (titre: string, categorie: string | null): Fiche => ({
  id: identifiant(titre), categorie: categorie || 'logiciels', guide: '', images: [], fichiers: [],
  entete: { titre, resume: '', etiquettes: [], etat: 'actif', source: sourceVide(categorie ? sourceProbable(categorie) : 'github'), partage: 'prive', ajoute_le: aujourdhui(), verifie_le: aujourdhui(), voir_aussi: [] },
});
const SOURCES: Record<Source['type'], { nom: string; aide: string }> = {
  github: { nom: t.edition.unDepotGithub, aide: t.edition.rienCopieFicheAfficheReadme },
  winget: { nom: t.edition.unLogicielWindows, aide: t.edition.installeClicAvecWinget },
  lien: { nom: t.edition.unSiteWeb, aide: t.edition.ficheMenePageOfficielle },
  fichiers: { nom: t.edition.mesFichiers, aide: t.edition.fichiersSontGardesDansArchive },
  aucune: { nom: t.edition.justeDuTexte, aide: t.edition.procedureTutoListeIdeeTout },
};
/** Le rayon proposé quand on change d'origine sans en avoir choisi un. */
const sansConstat = (c: Constats | undefined, nom: string): Constats => Object.fromEntries(Object.entries(c ?? {}).filter(([n]) => n !== nom));
/** Dans une archive, dire aussi quel fichier est en cause. */
const direProbleme = (nom: string) => (p: Probleme) => { const m = p.ligne ? t.edition.ligne(p.message, p.ligne) : p.message; return p.chemin === nom ? m : `${p.chemin.slice(nom.length + 2)} : ${m}`; };
const RAYON: Record<Source['type'], string> = { github: 'logiciels', winget: 'logiciels', lien: 'sites', fichiers: 'ressources', aucune: 'procedures' };
const sourceVide = (t: Source['type']): Source => t === 'github' ? { type: t, depot: '' } : t === 'winget' ? { type: t, id: '' } : t === 'lien' ? { type: t, url: '' } : { type: t };

export function Edition({ route }: { route: Route }) {
  const { etat, pont, archive, avis } = useBabel();
  const modifier = route.page === 'modifier', cle = modifier ? route.id : 'nouveau';
  const [depart, setDepart] = useState<Brouillon | null>(null);
  const [reprise, setReprise] = useState<Brouillon | null>(null);
  const [erreur, setErreur] = useState('');
  const etatInitial = useRef(etat!);

  const neuf = useCallback(async (): Promise<Brouillon> => {
    if (!modifier) return { cle, date: 0, fiche: vierge(route.q.get('titre') ?? '', listeCategories(etatInitial.current.catalogue).find((c) => c === route.q.get('categorie')) ?? null), gros: [], relu: false, idFixe: false };
    const { catalogue } = etatInitial.current, connue = catalogue.entrees.find((x) => x.id === route.id);
    if (!connue) throw new Souci('introuvable', t.edition.fichePasDansArchive);
    const { entree: e, guide, images, fichiers, secours, version } = await archive.lire(connue), ids = new Set(catalogue.entrees.map((x) => x.id));
    const { titre, resume, etiquettes, etat, source, partage, licence, ajoute_le, verifie_le, voir_aussi, salle, etapes } = e;
    const entete: Entete = { titre, resume, etiquettes, etat, source, partage, voir_aussi: voir_aussi.filter((x) => ids.has(x)), ...(etapes ? { etapes: etapes.map((x) => ({ ...x, fiches: x.fiches.filter((y) => ids.has(y)) })) } : {}), ...(licence ? { licence } : {}), ...(ajoute_le ? { ajoute_le } : {}), ...(verifie_le ? { verifie_le } : {}), ...(salle ? { salle } : {}) };
    return { cle, date: 0, fiche: { id: e.id, categorie: e.categorie, entete, guide, images, fichiers, secours, depart: { categorie: e.categorie, sha: version } }, gros: [], relu: false, idFixe: true };
  }, [cle, modifier, route.id, archive]); // eslint-disable-line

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

  if (erreur) return <main className="vide"><h1>{t.edition.impossibleOuvrirFiche}</h1><p>{erreur}</p><a className="bouton" href="#/">{t.edition.retourAAccueil}</a></main>;
  if (!depart) return <main className="vide"><p role="status">{t.edition.ouverture}</p></main>;
  if (reprise) return (
    <main className="vide">
      <h1>{t.edition.brouillonTAttend}</h1>
      <p>{t.edition.enregistreLe(reprise.fiche.entete.titre || t.edition.sansTitre, jour(reprise.date))}</p>
      <div className="actions centre">
        <button type="button" className="bouton fort" onClick={() => { setDepart(reprise); setReprise(null); }}>{t.edition.reprendreLeBrouillon}</button>
        <button type="button" className="bouton" onClick={() => { void pont.brouillonSupprimer(cle).catch((x) => avis(souci(x).message, 'erreur')); setReprise(null); }}>{t.edition.jeterRepartirZero}</button>
      </div>
    </main>
  );
  return <Formulaire key={cle} depart={depart} modifier={modifier} />;
}

function Formulaire({ depart, modifier }: { depart: Brouillon; modifier: boolean }) {
  const { etat, pont, archive, coffre, connexion, avis, appliquer, avancements, suivreTravail, rafraichir } = useBabel();
  const [b, setB] = useState(depart);
  const [apercu, setApercu] = useState(false);
  const [occupe, setOccupe] = useState('');
  const [erreur, setErreur] = useState('');
  const [problemes, setProblemes] = useState<Probleme[]>([]);
  const [conflit, setConflit] = useState<Conflit | null>(null);
  const [adresse, setAdresse] = useState('');
  const [paquets, setPaquets] = useState<Paquet[] | null>(null);
  const [filtre, setFiltre] = useState(''), [examen, setExamen] = useState('');
  const [etiquettes, setEtiquettes] = useState(depart.fiche.entete.etiquettes.join(', '));
  const zone = useRef<HTMLTextAreaElement>(null), choix = useRef<HTMLInputElement>(null), choixDansTexte = useRef<HTMLInputElement>(null);
  const touche = useRef(false), fini = useRef(false), garder = useRef<(() => Promise<void>) | null>(null);
  const f = b.fiche, h = f.entete, s = h.source, catalogue = etat!.catalogue;

  const majB = useCallback((g: (x: Brouillon) => Brouillon) => { touche.current = true; setB(g); }, []);
  const maj = useCallback((x: Partial<Fiche>) => majB((y) => ({ ...y, fiche: { ...y.fiche, ...x } })), [majB]);
  const majEntete = useCallback((x: Partial<Entete>) => majB((y) => { const e = { ...y.fiche.entete, ...x }; return { ...y, fiche: { ...y.fiche, entete: e, id: y.idFixe ? y.fiche.id : identifiant(e.titre) } }; }), [majB]);

  // Brouillon enregistré tout seul, un instant après la dernière frappe, et tout de suite si on quitte la page ou l'app.
  useEffect(() => {
    if (!touche.current) return;
    garder.current = async () => {
      garder.current = null; clearTimeout(minuterie);
      if (!fini.current) await pont.brouillonEcrire(b.cle, { ...b, date: Date.now() }).catch((x) => setErreur(t.edition.brouillonPasPuEtreEnregistre(souci(x).message)));
    };
    const minuterie = setTimeout(() => void garder.current?.(), 700);
    return () => clearTimeout(minuterie);
  }, [b, pont]);
  useEffect(() => {
    const retirer = suivreSaisie(async () => { await garder.current?.(); });
    return () => { retirer(); void garder.current?.(); };
  }, []);

  const doublon = useMemo(() => catalogue.entrees.find((e) => e.id !== (modifier ? f.id : '') && (
    (s.type === 'github' && e.source.type === 'github' && s.depot.toLowerCase() === e.source.depot.toLowerCase()) || (s.type === 'winget' && e.source.type === 'winget' && s.id.toLowerCase() === e.source.id.toLowerCase()))), [catalogue, s, modifier, f.id]);

  async function lireGithub() {
    const depot = adresse.trim().replace(/^(?:https?:\/\/)?(?:www\.)?github\.com\//i, '').split(/[?#]/)[0]!.split('/').slice(0, 2).join('/').replace(/\.git$/, '');
    if (!DEPOT_VALIDE.test(depot)) return setErreur(t.edition.adressePasCelleDepotGithub);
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
        const r = await reduire(x, coffre ? pont : undefined);
        const brut = x instanceof File ? x.name.replace(/\.[^.]+$/, '') : '';
        // Un collage arrive toujours sous le nom « image ».
        const base = /^(image|capture d.écran.*|screenshot.*|clipboard.*|)$/i.test(brut) ? 'capture' : identifiant(brut).slice(0, 40);
        majB((y) => {
          const nom = nomSuivant(y.fiche.images, base, r.extension);
          const z = zone.current, p = z?.selectionStart ?? y.fiche.guide.length;
          const guide = inserer ? `${y.fiche.guide.slice(0, p).replace(/\s*$/, '')}\n\n![](images/${nom})\n\n${y.fiche.guide.slice(p).replace(/^\s*/, '')}`.replace(/^\n+/, '') : y.fiche.guide;
          return { ...y, relu: false, fiche: { ...y.fiche, guide, images: [...y.fiche.images, { nom, taille: r.taille, base64: r.base64 }] } };
        });
      } catch (e) { setErreur(souci(e).message); }
    }
  }, [majB, coffre, pont]);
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
    if (ancienne) change(ancienne.nom, nomSuivant(images, 'capture', ancienne.nom.split('.').pop()!));
    change(nom, `00-couverture.${ext}`);
    return { ...y, fiche: { ...y.fiche, images, guide } };
  });
  const urlImage = useCallback((nom: string) => { const i = f.images.find((x) => x.nom === nom); return i ? archive.adresse(f, i) : null; }, [f, archive]);

  async function ajouterFichiers() {
    setErreur('');
    try {
      for (const c of await pont.choisirFichiers()) {
        setExamen(c.nom);
        const petit = c.taille <= LIMITE_PETIT_FICHIER, base64 = petit ? await pont.lireChoisi(c.chemin) : '';
        const { problemes: p, partiel } = await examiner(c.nom, petit ? memoire(depuisBase64(base64)) : lecteurDe(pont, c));
        const constat = p.length || partiel ? { [c.nom]: { messages: [...new Set([...p.map(direProbleme(c.nom)), ...(partiel ? [t.edition.controlePartiel] : [])])], image: petit && /\.(jpe?g|png|webp)$/i.test(c.nom) } } : {};
        majB((y) => ({ ...y, garde: p.length || partiel ? false : y.garde, constats: { ...sansConstat(y.constats, c.nom), ...constat },
          ...(petit || coffre ? { fiche: { ...y.fiche, fichiers: [...y.fiche.fichiers.filter((x) => x.nom !== c.nom), { nom: c.nom, taille: c.taille, ...(petit ? { base64 } : { chemin: c.chemin }) }] } } : { gros: [...y.gros.filter((g) => g.chemin !== c.chemin), c] }) }));
      }
    } catch (x) { if (souci(x).genre !== 'annule') setErreur(souci(x).message); } finally { setExamen(''); }
  }
  /** Retire d'une image sa position, son auteur et ses textes cachés, sans toucher aux pixels. */
  function nettoyer(nom: string) {
    const j = f.fichiers.find((x) => x.nom === nom), o = j?.base64 && nettoyerImage(depuisBase64(j.base64)); if (!o) return;
    majB((y) => ({ ...y, constats: sansConstat(y.constats, nom), fiche: { ...y.fiche, fichiers: y.fiche.fichiers.map((x) => (x.nom === nom ? { ...x, taille: o.length, base64: versBase64(o) } : x)) } }));
    avis(t.edition.infosRetirees(nom));
  }
  const constats = Object.entries(b.constats ?? {}).filter(([nom]) => f.fichiers.some((x) => x.nom === nom) || b.gros.some((x) => x.nom === nom));

  const retirees = useMemo(() => (etat!.chiffree ? { retirees: etat!.chiffree.corbeille.map((x) => x.carte.id) } : undefined), [etat]);
  const relecture = useMemo(() => controler(f, catalogue, retirees), [f, catalogue, retirees]);
  const nouvelles = f.images.some((i) => i.base64);
  const manque = s.type === 'github' && !s.depot ? t.edition.donnerAdresseDepotGithubOu : s.type === 'winget' && !s.id ? t.edition.donnerIdentifiantWingetLogiciel : s.type === 'lien' && !/^https:\/\/[^/\s]+\.\S+$/.test(s.url) ? t.edition.donnerAdresseSiteHttps
    : f.nouvelleCategorie && !categorieValide(f.categorie) ? (f.nouvelleCategorie.nom.trim() ? t.edition.nomCategorieDejaPrisPar : t.edition.donnerNomNouvelleCategorie) : !h.titre.trim() ? t.edition.donnerNomFiche : !h.resume.trim() ? t.edition.ecrireLeResume : h.resume.length > 200 ? t.edition.raccourcirResume200Caracteres : nouvelles && !b.relu ? t.edition.relireCapturesPuisCocherCase : constats.length && !b.garde ? t.edition.regarderFichiers : '';

  async function publierFiche(base = b) {
    setErreur(''); setProblemes([]); setConflit(null); setOccupe('publier');
    let actuel = base;
    try {
      if (coffre) {
        // Une étape sans fiche n'apprend rien : elle ne part pas.
        const etapes = base.fiche.entete.etapes?.filter((x) => x.fiches.length);
        const i = await suivreTravail('publication', () => archive.enregistrer({ ...base.fiche, entete: { ...base.fiche.entete, etapes } }));
        fini.current = true;
        await pont.brouillonSupprimer(b.cle).catch(() => {});
        appliquer(i); avis(modifier ? t.edition.modificationsPubliees : t.edition.fichePubliee); aller(`fiche/${base.fiche.id}`);
        return;
      }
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
      const i = await archive.enregistrer(actuel.fiche);
      fini.current = true;
      await pont.brouillonSupprimer(b.cle).catch(() => {});
      const src = actuel.fiche.entete.source;
      if (etaitFichiers || (src.type === 'fichiers' && src.fichiers?.length)) await nettoyerRelease(pont, depot, tag, src.type === 'fichiers' ? src.fichiers ?? [] : []).catch(() => {});
      appliquer(i);
      avis(!i ? t.edition.rienAChange : modifier ? t.edition.modificationsPubliees : t.edition.fichePubliee);
      aller(`fiche/${tag}`);
    } catch (x) {
      if (x instanceof Conflit) setConflit(x);
      else if (x instanceof Refus) setProblemes(x.problemes);
      else setErreur(souci(x).message);
    } finally { setOccupe(''); }
  }
  async function abandonner() { fini.current = true; await pont.brouillonSupprimer(b.cle).catch(() => {}); aller(modifier ? `fiche/${f.id}` : ''); }

  const parent = parentDe(f.categorie);
  const envoi = avancements.publication, parcoursActuel = f.parcours !== undefined ? f.parcours : catalogue.parcours.flatMap((p) => p.etapes.filter((e) => e.fiches.includes(f.id)).map((e) => ({ id: p.id, etape: e.titre })))[0] ?? null;
  const vide = !f.guide.replace(/<!--[\s\S]*?-->/g, '').replace(/^#.*$/gm, '').trim();

  return (
    <main className="edition" onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) e.preventDefault(); }} onDrop={(e) => { e.preventDefault(); const l = imagesDe(e.dataTransfer); if (l.length) void ajouterImages(l, false); else setErreur(t.edition.seulesImagesSeDeposentIci); }}>
      <Entree salle={salleDe({ ...h, categorie: f.categorie })}><h1>{modifier ? t.edition.modifier(depart.fiche.entete.titre) : t.edition.nouvelleFiche}</h1></Entree>
      <fieldset disabled={occupe === 'publier'}>
        <section>
          <h2>{t.edition.quQueJeGarde}</h2>
          <div className="sources" role="radiogroup" aria-label={t.edition.origine}>
            {(Object.keys(SOURCES) as Source['type'][]).map((t) => <label key={t}><input type="radio" name="source" checked={s.type === t} onChange={() => { majEntete({ source: sourceVide(t) }); setPaquets(null); if (!modifier && f.categorie === RAYON[s.type]) maj({ categorie: RAYON[t] }); }} /><span>{SOURCES[t].nom}</span></label>)}
          </div>
          <p className="aide">{SOURCES[s.type].aide}</p>
          {s.type === 'github' && <form className="ligne" onSubmit={(e) => { e.preventDefault(); void lireGithub(); }}>
            <label>{t.edition.adresseDuDepot}{' '}<input value={adresse} placeholder={s.depot ? `https://github.com/${s.depot}` : 'https://github.com/auteur/projet'} onChange={(e) => setAdresse(e.target.value)} autoFocus={!modifier} /></label>
            <button type="submit" className="bouton" disabled={!adresse.trim() || !!occupe}>{occupe === 'github' ? t.edition.lecture : t.edition.remplirLaFiche}</button>
          </form>}
          {s.type === 'github' && s.depot && <p className="aide">{t.edition.depotChoisi}{' '}<strong>{s.depot}</strong></p>}
          {s.type === 'winget' && <>
            <div className="ligne">
              <label>{t.edition.identifiantWinget}{' '}<input value={s.id} placeholder="7zip.7zip" onChange={(e) => majEntete({ source: { ...s, id: e.target.value.trim() } })} /></label>
              {!pont.telephone && <button type="button" className="bouton" disabled={!!occupe} onClick={() => void listerPaquets()}>{occupe === 'winget' ? t.edition.lecture : t.edition.choisirParmiMesLogiciels}</button>}
            </div>
            {paquets && <div className="paquets"><label>{t.edition.filtrer}{' '}<input value={filtre} onChange={(e) => setFiltre(e.target.value)} autoFocus /></label><ul>{paquets.filter((p) => `${p.nom} ${p.id}`.toLowerCase().includes(filtre.toLowerCase())).slice(0, 60).map((p) => <li key={p.id}><button type="button" onClick={() => choisirPaquet(p)}><strong>{p.nom}</strong><span>{p.id}</span></button></li>)}</ul></div>}
            <label>{t.edition.siteOfficielFacultatif}{' '}<input value={s.lien ?? ''} placeholder="https://" onChange={(e) => { const { lien: _, ...reste } = s; const v = e.target.value.trim(); majEntete({ source: v ? { ...reste, lien: v } : reste }); }} /></label>
            <label>{t.edition.depotGithubProjetFacultatif}{' '}<input value={s.depot ?? ''} placeholder="auteur/projet" onChange={(e) => { const { depot: _, ...reste } = s; const v = e.target.value.trim().replace(/^https:\/\/github\.com\//, '').replace(/(\.git|\/)$/, ''); majEntete({ source: v ? { ...reste, depot: v } : reste }); }} /><small>{t.edition.sonReadmeServiraGuide}</small></label>
          </>}
          {s.type === 'lien' && <>
            <label>{t.edition.adresseDuSite}{' '}<input value={s.url} placeholder="https://" onChange={(e) => majEntete({ source: { ...s, url: e.target.value.trim() } })} /></label>
            <label>{t.edition.depotGithubProjetFacultatif}{' '}<input value={s.depot ?? ''} placeholder="auteur/projet" onChange={(e) => { const { depot: _, ...reste } = s; const v = e.target.value.trim().replace(/^https:\/\/github\.com\//, '').replace(/(\.git|\/)$/, ''); majEntete({ source: v ? { ...reste, depot: v } : reste }); }} /><small>{t.edition.sonReadmeServiraGuide}</small></label>
          </>}
          {doublon && <p className="attention">{t.edition.dejaDansArchive}{' '}<a href={`#/fiche/${doublon.id}`}>{doublon.titre}</a>.</p>}
        </section>

        <section className="champs">
          <h2>{t.edition.presentation}</h2>
          <label className="large">{t.edition.nom}{' '}<input value={h.titre} onChange={(e) => majEntete({ titre: e.target.value })} /></label>
          <label className="large">{t.edition.resumePhrase}{' '}<input value={h.resume} onChange={(e) => majEntete({ resume: e.target.value })} aria-describedby="compte" /><small id="compte" className={h.resume.length > 200 ? 'trop' : ''}>{t.edition.sur200(h.resume.length)}</small></label>
          <label>{t.edition.categorie}{' '}<select value={f.nouvelleCategorie ? '+' : f.categorie} onChange={(e) => (e.target.value === '+' ? maj({ categorie: '', nouvelleCategorie: { nom: '', phrase: '' } }) : maj({ categorie: e.target.value, nouvelleCategorie: undefined }))}>{listeCategories(catalogue).map((c) => <option key={c} value={c}>{nomDecale(c, catalogue)}</option>)}<option value="+">{t.edition.nouvelleCategorie}</option></select></label>
          {f.nouvelleCategorie && <div className="champs large">
            <label>{t.edition.nomCategorie}{' '}<input value={f.nouvelleCategorie.nom} placeholder={t.edition.jeuxVideo} onChange={(e) => maj({ categorie: (parent ? `${parent}/` : '') + identifiant(e.target.value), nouvelleCategorie: { ...f.nouvelleCategorie!, nom: e.target.value } })} autoFocus /></label>
            {coffre && <label>{t.rayon.dans}{' '}<select value={parent} onChange={(e) => maj({ categorie: (e.target.value ? `${e.target.value}/` : '') + identifiant(f.nouvelleCategorie!.nom) })}><option value="">{t.rayon.aucun}</option>{listeCategories(catalogue).map((c) => <option key={c} value={c}>{nomDecale(c, catalogue)}</option>)}</select></label>}
            <label>{t.edition.quElleContientFacultatif}{' '}<input value={f.nouvelleCategorie.phrase} onChange={(e) => maj({ nouvelleCategorie: { ...f.nouvelleCategorie!, phrase: e.target.value } })} /></label>
          </div>}
          <label>{t.edition.etiquettesSepareesParVirgules}{' '}<input value={etiquettes} list="etiquettes-connues" onChange={(e) => { setEtiquettes(e.target.value); majEntete({ etiquettes: [...new Set(e.target.value.split(',').map((x) => x.trim()).filter(Boolean))] }); }} /></label>
          <details className="large"><summary>{t.edition.plusDeDetails}</summary><div className="champs">
            {catalogue.parcours.length > 0 && <label>{t.edition.parcours}{' '}<select value={parcoursActuel ? `${parcoursActuel.id}\n${parcoursActuel.etape}` : ''} onChange={(e) => { const [id, etape] = e.target.value.split('\n'); maj({ parcours: id && etape ? { id, etape } : null }); }}><option value="">{t.edition.aucun}</option>{catalogue.parcours.map((p) => <optgroup key={p.id} label={p.titre}>{p.etapes.map((e) => <option key={e.titre} value={`${p.id}\n${e.titre}`}>{e.titre}</option>)}</optgroup>)}</select></label>}
            <label>{t.edition.etat}{' '}<select value={h.etat} onChange={(e) => majEntete({ etat: e.target.value as Entete['etat'] })}><option value="actif">{t.edition.enService}</option><option value="en-pause">{t.edition.enPause}</option><option value="archive">{t.edition.archive}</option></select></label>
            <label>{t.edition.partage}{' '}<select value={h.partage} onChange={(e) => majEntete({ partage: e.target.value as Entete['partage'] })}><option value="prive">{t.edition.pourMoi}</option><option value="partageable">{t.edition.peutEtrePartage}</option></select></label>
            <label>{t.edition.licence}{' '}<input value={h.licence ?? ''} onChange={(e) => majEntete({ licence: e.target.value })} /></label>
            <label>{t.edition.verifieLe}{' '}<input type="date" value={h.verifie_le ?? ''} onChange={(e) => majEntete({ verifie_le: e.target.value })} /></label>
            <label>{t.edition.voirAussi}{' '}<select value="" onChange={(e) => { if (e.target.value) majEntete({ voir_aussi: [...h.voir_aussi, e.target.value] }); }}><option value="">{t.edition.ajouterUneFiche}</option>{catalogue.entrees.filter((e) => e.id !== f.id && !h.voir_aussi.includes(e.id)).map((e) => <option key={e.id} value={e.id}>{e.titre}</option>)}</select></label>
            {h.voir_aussi.length > 0 && <p className="etiquettes large">{h.voir_aussi.map((v) => <button type="button" key={v} aria-label={t.edition.retirer(v)} onClick={() => majEntete({ voir_aussi: h.voir_aussi.filter((x) => x !== v) })}>{catalogue.entrees.find((e) => e.id === v)?.titre ?? v} ×</button>)}</p>}
            <ChoixSalle valeur={h.salle} auto={salleDe({ ...h, categorie: f.categorie, salle: undefined })} change={(salle) => majEntete({ salle })} />
          </div></details>
        </section>

        <section>
          <h2>{depotDe(s) ? t.edition.mesNotesFacultatif : t.edition.texte}</h2>
          <p className="aide">{depotDe(s) ? t.edition.readmeDepotAfficheDejaAjouter : pont.telephone ? t.edition.boutonsMettentFormeLigneCurseur : t.edition.collerCaptureAvecCtrlV}</p>
          <div className="onglets">
            <button type="button" aria-pressed={!apercu} onClick={() => setApercu(false)}>{t.edition.ecrire}</button><button type="button" aria-pressed={apercu} onClick={() => setApercu(true)}>{t.edition.apercu}</button>
            {vide && !depotDe(s) && <button type="button" className="texte" onClick={() => { maj({ guide: modeleGuide(f.categorie) }); setApercu(false); }}>{t.edition.partirDuModele(f.nouvelleCategorie?.nom || infosCategorie(f.categorie, catalogue).nom)}</button>}
          </div>
          {!apercu && <div className="mise-en-forme" role="toolbar" aria-label={t.edition.miseEnForme}>
            {([[t.edition.titre, Heading2, (l) => (l.startsWith('## ') ? l.slice(3) : `## ${l.replace(/^#+ /, '')}`)], [t.edition.puce, List, (l) => (l.startsWith('- ') ? l.slice(2) : `- ${l.replace(/^\d+\. /, '')}`)], [t.edition.etape, ListOrdered, (l, n) => (/^\d+\. /.test(l) ? l.replace(/^\d+\. /, '') : `${n}. ${l.replace(/^- /, '')}`)]] as [string, LucideIcon, (l: string, n: number) => string][]).map(([nom, I, g]) =>
              <button key={nom} type="button" onPointerDown={(e) => e.preventDefault()} onClick={() => formerLignes(g)}><I aria-hidden="true" />{nom}</button>)}
            <button type="button" onPointerDown={(e) => e.preventDefault()} onClick={mettreEnGras}><Bold aria-hidden="true" />{t.edition.gras}</button>
            <button type="button" onPointerDown={(e) => e.preventDefault()} onClick={() => choixDansTexte.current?.click()}><ImagePlus aria-hidden="true" />{t.edition.image}</button>
            <input ref={choixDansTexte} type="file" accept="image/*" multiple hidden aria-label={t.edition.imagePlacerDansTexte} onChange={(e) => { void ajouterImages([...e.target.files ?? []], true); e.target.value = ''; }} />
          </div>}
          {apercu ? <div className="apercu">{vide && !f.images.length ? <p>{t.edition.rienMontrerPourMoment}</p> : <Guide texte={f.guide} prefixe="a-" image={(x) => urlImage(decoder(x).replace(/^(\.\/)?images\//, ''))} lien={(l) => { if (/^https?:/.test(l)) void pont.ouvrir(l); }} />}</div>
            : <textarea ref={zone} value={f.guide} aria-label={t.edition.texteDuGuide} spellCheck onChange={(e) => maj({ guide: e.target.value })} onPaste={(e) => { const l = imagesDe(e.clipboardData); if (l.length) { e.preventDefault(); void ajouterImages(l, true); } }} />}
        </section>

        <section>
          <h2>{t.edition.images}</h2>
          <input ref={choix} type="file" accept="image/*" multiple hidden onChange={(e) => { void ajouterImages([...e.target.files ?? []], false); e.target.value = ''; }} />
          {f.images.length > 0 && <ul className="captures">{f.images.map((i) => (
            <li key={i.nom}>
              <img src={urlImage(i.nom) ?? ''} alt={legendeDe(i.nom) || i.nom} />
              {i.nom.startsWith('00-') ? <p>{t.edition.couverture}</p> : <input aria-label={t.edition.legendeDe(i.nom)} placeholder={t.edition.legende} value={legendeDe(i.nom) ?? ''} onChange={(e) => legender(i.nom, e.target.value)} />}
              <div>{!i.nom.startsWith('00-') && <button type="button" className="texte" onClick={() => couverture(i.nom)}>{t.edition.enCouverture}</button>}<button type="button" className="texte" onClick={() => retirerImage(i.nom)} aria-label={t.edition.retirer2(i.nom)}>{t.edition.retirer3}</button></div>
            </li>))}</ul>}
          <button type="button" className="bouton" onClick={() => choix.current?.click()}>{t.edition.ajouterDesImages}</button>
        </section>

        {coffre && (h.etapes || f.categorie.split('/')[0] === 'procedures') && <EditerEtapes etapes={h.etapes ?? []} fiches={catalogue.entrees.filter((e) => e.id !== f.id)} change={(etapes) => majEntete({ etapes: etapes.length ? etapes : undefined })} />}

        {(s.type === 'fichiers' || f.fichiers.length > 0 || !['logiciels', 'mes-outils', 'sites'].includes(f.categorie)) && <section>
          <h2>{t.edition.fichiers}</h2>
          <ul className="fichiers">
            {s.type === 'fichiers' && s.fichiers?.map((x) => <li key={x.nom}><span className="fichier-nom">{x.nom}</span><span className="fichier-taille">{octets(x.taille)}</span><button type="button" className="bouton petit" onClick={() => majEntete({ source: { type: 'fichiers', fichiers: s.fichiers!.filter((y) => y.nom !== x.nom) } })}>{t.edition.retirer3}</button></li>)}
            {f.fichiers.map((x) => <li key={x.nom}><span className="fichier-nom">{x.nom}</span><span className="fichier-taille">{octets(x.taille)}</span><button type="button" className="bouton petit" onClick={() => maj({ fichiers: f.fichiers.filter((y) => y.nom !== x.nom) })}>{t.edition.retirer3}</button></li>)}
            {b.gros.map((x) => <li key={x.chemin}><span className="fichier-nom">{x.nom}</span><span className="fichier-taille">{t.edition.envoyePublication(octets(x.taille))}</span><button type="button" className="bouton petit" onClick={() => majB((y) => ({ ...y, gros: y.gros.filter((g) => g.chemin !== x.chemin) }))}>{t.edition.retirer3}</button></li>)}
          </ul>
          {b.gros.length > 0 && s.type !== 'fichiers' && <p className="attention">{t.edition.fichierPlus5MoDemande}</p>}
          <button type="button" className="bouton" disabled={!!examen} onClick={() => void ajouterFichiers()}>{examen ? t.edition.controleDe(examen) : t.edition.ajouterDesFichiers}</button>
          {constats.length > 0 && <div className="constats" role="status">
            <p><strong>{t.edition.fichiersRevelent}</strong></p>
            <ul>{constats.map(([nom, c]) => <li key={nom}><span className="fichier-nom">{nom}</span><ul>{c.messages.slice(0, 12).map((m) => <li key={m}>{m}</li>)}</ul>{c.image && <button type="button" className="bouton petit" aria-label={t.edition.retirerInfosDe(nom)} onClick={() => nettoyer(nom)}>{t.edition.retirerInfos}</button>}</li>)}</ul>
            <label className="case"><input type="checkbox" checked={!!b.garde} onChange={(e) => majB((y) => ({ ...y, garde: e.target.checked }))} />{' '}{t.edition.garderQuandMeme}</label>
          </div>}
        </section>}
      </fieldset>

      <footer className="publier">
        {conflit && <div className="conflit" role="alert">
          <p><strong>{t.edition.ficheChangeAilleursPendantModification}</strong>{' '}{t.edition.choisirVersionGarder}</p>
          <div className="deux"><div><h3>{t.edition.laMienne}</h3><pre>{relecture.texte}</pre></div><div><h3>{t.edition.celleDeGithub}</h3><pre>{conflit.leur}</pre></div></div>
          <div className="actions"><button type="button" className="bouton" onClick={() => { const n = { ...b, fiche: { ...f, depart: { categorie: f.depart!.categorie, sha: conflit.sha } } }; majB(() => n); void publierFiche(n); }}>{t.edition.publierLaMienne}</button><button type="button" className="bouton" onClick={() => void abandonner().then(rafraichir)}>{t.edition.garderCelleGithub}</button></div>
        </div>}
        {problemes.length > 0 && <ul className="problemes" role="alert">{problemes.map((p, i) => <li key={i} className={p.niveau}>{p.message}{p.ligne ? ` (ligne ${p.ligne})` : ''}</li>)}</ul>}
        {!problemes.length && relecture.problemes.some((p) => p.niveau === 'attention') && <ul className="problemes">{relecture.problemes.filter((p) => p.niveau === 'attention').slice(0, 5).map((p, i) => <li key={i} className="attention">{p.message}{p.ligne ? ` (ligne ${p.ligne})` : ''}</li>)}</ul>}
        {erreur && <p className="erreur" role="alert">{erreur}</p>}
        {nouvelles && <label className="case"><input type="checkbox" checked={b.relu} onChange={(e) => majB((y) => ({ ...y, relu: e.target.checked }))} />{' '}{t.edition.aiReluCapturesAucunMot}</label>}
        <div className="actions">
          <button type="button" className="bouton fort" disabled={!!manque || !!occupe} onClick={() => void publierFiche()}>{occupe === 'publier' ? (envoi ? t.edition.envoi(octets(envoi.recu), envoi.total ? octets(envoi.total) : '') : t.edition.publication) : modifier ? t.edition.publierLesModifications : t.edition.publierLaFiche}</button>
          {envoi && <button type="button" className="bouton" onClick={() => void pont.annuler('publication')}>{t.edition.annulerEnvoi}</button>}
          <button type="button" className="bouton" disabled={!!occupe} onClick={() => void abandonner()}>{t.edition.abandonner}</button>
          <p>{manque || (relecture.entree?.manques.length ? t.edition.publiableResteraCompleter(relecture.entree.manques.join(', ')) : t.edition.brouillonEnregistreFurMesure)}</p>
        </div>
      </footer>
    </main>
  );
}
