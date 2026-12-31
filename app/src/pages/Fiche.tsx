import { t } from '../../../noyau/textes.ts';
import { Box, Pencil, Share2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { decoder, ficheVisee } from '../../../noyau/fiche.ts';
import { ancre } from '../../../noyau/index.ts';
import { type Entree, type Etape, depotDe } from '../../../noyau/types.ts';
import { useBabel, useImages } from '../contexte.tsx';
import { cheminDans, imagesDuReadme, lireReadme, type Readme } from '../coeur/distant.ts';
import { jour, mois, octets } from '../coeur/format.ts';
import type { Lue } from '../coeur/archive.ts';
import { supprimer, type Joint } from '../coeur/operations.ts';
import { secourir } from '../coeur/partage.ts';
import { demander, souci, type Origine } from '../coeur/pont.ts';
import { dernierRelease, nettoyerRelease, releaseParNom, type Release } from '../coeur/releases.ts';
import { Galerie, type Vue } from '../pieces/Galerie.tsx';
import { Copier, Guide, sommaire } from '../pieces/Guide.tsx';
import { salleDe } from '../../../noyau/salles.ts';
import { DECORS, Vignette } from '../pieces/Decor.tsx';
import { Etapes, useCoches } from '../pieces/Etapes.tsx';
import { Historique } from '../pieces/Historique.tsx';
import { Avancee, useInstalles } from '../pieces/Installer.tsx';
import { Chemin } from '../pieces/Rayons.tsx';
import { estModele, Visualiseur } from '../pieces/Visualiseur.tsx';
import { Riche } from '../pieces/Riche.tsx';
import { Partager } from '../pieces/Partager.tsx';
import { aller, versRecherche } from '../route.ts';

interface Depot { description: string | null; private: boolean; pushed_at?: string; archived?: boolean; version: Release | null }

export function Fiche({ id }: { id: string }) {
  const { etat } = useBabel();
  const e = etat!.catalogue.entrees.find((x) => x.id === id);
  if (!e) return <main className="vide"><Vignette salle="archives" /><h1>{t.fiche.ficheIntrouvable}</h1><p>{t.fiche.pasDansArchiveEllePeut(id)}</p><a className="bouton" href="#/">{t.fiche.retourAAccueil}</a></main>;
  return <Page key={e.id} e={e} />;
}

/** La carte `carte` s'affiche tout de suite ; le reste de la fiche arrive dès qu'il est lu. */
function Page({ e: carte }: { e: Entree }) {
  const { pont, etat, connexion, archive, coffre, avis, appliquer } = useBabel();
  const image = useImages();
  const [lue, setLue] = useState<Lue | null>(null), e = lue?.entree ?? carte, guide = lue?.guide ?? null;
  const [readme, setReadme] = useState<Readme | null>(null);
  const [depot, setDepot] = useState<Depot | null>(null);
  const [probleme, setProbleme] = useState('');
  const [distance, setDistance] = useState('');
  const [plein, setPlein] = useState<number | null>(null);
  const [partage, setPartage] = useState(false);
  const [occupe, setOccupe] = useState('');
  const [suppression, setSuppression] = useState(false);
  const [nom, setNom] = useState('');
  const version = carte.jeton ?? etat!.arbre.get(`${carte.categorie}/${carte.id}/README.md`)?.sha;
  const source = depotDe(e.source);

  useEffect(() => { document.title = `${e.titre} - Babel`; window.scrollTo(0, 0); return () => { document.title = 'Babel'; }; }, [e.titre]);
  useEffect(() => {
    let vivant = true;
    archive.lire(carte).then((l) => { if (vivant) { setLue(l); setProbleme(''); } }, (x) => { if (vivant) setProbleme(souci(x).genre === 'hors_ligne' ? t.fiche.fichePasEncoreEteOuverte : souci(x).message); });
    return () => { vivant = false; };
  }, [archive, version, carte.categorie]); // eslint-disable-line
  useEffect(() => {
    if (!source) return;
    let vivant = true;
    void (async () => {
      try {
        const r = (await demander(pont, 'GET', `repos/${source}`)).corps;
        const [version, lu] = await Promise.all([dernierRelease(pont, source), lireReadme(pont, source)]);
        if (vivant) { setDepot({ ...r, version }); setReadme(lu); setDistance(''); }
      } catch (x) {
        const s = souci(x);
        if (vivant) setDistance(s.genre === 'introuvable' ? t.fiche.depotIntrouvableIlEteSupprime(source) : s.genre === 'hors_ligne' ? t.fiche.guideDepotDemandeConnexion : s.message);
      }
    })();
    return () => { vivant = false; };
  }, [pont, source]);

  const distantes = useMemo(() => (readme ? imagesDuReadme(readme) : []), [readme]);
  const vues = useMemo<Vue[]>(() => [
    ...e.images.filter((i) => !(i.nom.startsWith('00-') && (e.images.length > 1 || distantes.length))).flatMap((i) => { const url = image(e, i.nom); return url ? [{ cle: `images/${i.nom}`, url, legende: i.legende }] : []; }),
    ...distantes.map((i) => ({ cle: i.chemin, url: pont.urlImage(i.sha, i.chemin, source!), legende: i.legende })),
  ], [e, image, distantes, pont, source]);
  const ouvrir = useCallback((cle: string) => { const k = vues.findIndex((v) => v.cle === cle); if (k >= 0) setPlein(k); }, [vues]);

  const lien = useCallback((h: string) => {
    if (/^https?:/i.test(h)) return void pont.ouvrir(h).catch((x) => avis(souci(x).message, 'erreur'));
    const autre = ficheVisee(decoder(h));
    if (autre) return aller(`fiche/${autre}`);
    const f = document.getElementById('fichiers'); if (f) f.scrollIntoView({ behavior: 'smooth' });
  }, [pont, avis]);
  const lienDistant = useCallback((h: string) => {
    const c = cheminDans(readme!, h);
    // Une adresse qui sort du dépôt ne part pas au système : il pourrait l'ouvrir comme un fichier de l'appareil.
    if (c === null && !/^https?:/i.test(h)) return avis(t.natif.adresseRefusee, 'erreur');
    void pont.ouvrir(c !== null && !/^https?:/i.test(h) ? `https://github.com/${readme!.depot}/blob/HEAD/${c}` : h).catch((x) => avis(souci(x).message, 'erreur'));
  }, [pont, readme, avis]);
  const imageGuide = useCallback((s: string) => image(e, decoder(s).replace(/^(\.\/)?images\//, '')), [image, e]);
  const imageDistante = useCallback((s: string) => { const c = cheminDans(readme!, s), n = c ? readme!.arbre.get(c) : undefined; return n && c ? pont.urlImage(n.sha, c, readme!.depot) : null; }, [readme, pont]);

  const agir = async (quoi: string, faire: () => Promise<void>) => { setOccupe(quoi); try { await faire(); } catch (x) { avis(souci(x).message, 'erreur'); } finally { setOccupe(''); } };
  const archiver = () => agir('etat', async () => { appliquer(await archive.changerEtat(carte, e.etat === 'archive' ? 'actif' : 'archive')); avis(e.etat === 'archive' ? t.fiche.ficheNouveauService : t.fiche.ficheArchiveeElleResteConsultable); });
  const effacer = () => agir('supprimer', async () => {
    const i = await supprimer(pont, connexion.depot, e, nom);
    await nettoyerRelease(pont, connexion.depot, e.id, []).catch(() => avis(t.fiche.ficheSupprimeeMaisSesGros, 'erreur'));
    aller(''); appliquer(i); avis(t.fiche.estSupprimee(e.titre));
  });
  const jeter = () => agir('supprimer', async () => {
    const jeton = carte.jeton!;
    const i = await coffre!.publier([{ type: 'retirer', id: carte.id, base: jeton }]);
    aller(''); appliquer(i);
    avis(t.corbeille.mise(carte.titre), 'info', { nom: t.corbeille.defaire, faire: () => void coffre!.publier([{ type: 'remettre', jeton }]).then((x) => { appliquer(x); aller(`fiche/${carte.id}`); }, (x) => avis(souci(x).message, 'erreur')) });
  });
  const titres = [...(guide ? sommaire(guide).map((t) => ['g-', t] as const) : []), ...(readme ? sommaire(readme.texte).map((t) => ['r-', t] as const) : [])];
  const vieille = e.verifie_le && mois(e.verifie_le) > 12;

  return (
    <main className="fiche">
      <header className="fiche-tete">
        <div>
          <Chemin de={e.categorie} />
          <h1>{e.titre}</h1>
        </div>
        <div className="actions">
          {!pont.telephone && <button type="button" className="bouton" onClick={() => setPartage(true)} disabled={guide === null}><Share2 aria-hidden="true" />{t.fiche.partager}</button>}
          <a className="bouton" href={`#/modifier/${e.id}`}><Pencil aria-hidden="true" />{t.fiche.modifier}</a>
        </div>
      </header>
      <div className="fiche-haut">
        {vues.length ? <Galerie vues={vues} ouverte={plein} ouvrir={setPlein} /> : <div className="sans-image"><img className="couverture" src={DECORS[salleDe(e)]} alt="" /><p>{source && !readme && !distance ? t.fiche.lectureDuDepot : t.fiche.pasEncoreCapture}</p></div>}
        <aside>
          <p className="fiche-resume">{e.resume}</p>
          {(e.etat !== 'actif' || e.manques.length > 0 || vieille) && <ul className="etats">
            {e.etat === 'archive' && <li>{t.fiche.ficheArchivee}</li>}
            {e.etat === 'en-pause' && <li>{t.fiche.outilEnPause}</li>}
            {e.manques.length > 0 && <li>{t.fiche.aCompleter(e.manques.join(', '))}</li>}
            {vieille && <li>{t.fiche.pasVerifieeDepuisPlusAn}</li>}
          </ul>}
          <Obtenir e={e} lue={lue} depot={depot} probleme={distance} />
          <dl className="infos">
            {e.etiquettes.length > 0 && <><dt>{t.fiche.etiquettes}</dt><dd className="etiquettes">{e.etiquettes.map((t) => <a key={t} href={`#/${versRecherche({ etiquette: t })}`}>{t}</a>)}</dd></>}
            {e.licence && <><dt>{t.fiche.licence}</dt><dd>{e.licence}</dd></>}
            {e.verifie_le && <><dt>{t.fiche.verifieeLe}</dt><dd>{jour(e.verifie_le)}</dd></>}
            {e.voir_aussi.length > 0 && <><dt>{t.fiche.voirAussi}</dt><dd>{e.voir_aussi.map((v, i) => <span key={v}>{i ? ', ' : ''}<a href={`#/fiche/${v}`}>{etat!.catalogue.entrees.find((x) => x.id === v)?.titre ?? v}</a></span>)}</dd></>}
          </dl>
        </aside>
      </div>
      <div className="fiche-corps">
        <div className="fiche-texte">
          {probleme && <p className="erreur" role="alert">{probleme}</p>}
          {!!e.etapes?.length && <Suite id={e.id} etapes={e.etapes} />}
          {guide === null && !probleme && <p role="status">{t.fiche.lectureDuGuide}</p>}
          {guide !== null && (guide.replace(/<!--[\s\S]*?-->/g, '').replace(/^#.*$/gm, '').trim()
            ? <Guide texte={guide} image={imageGuide} lien={lien} ouvrirImage={(s) => ouvrir(decoder(s).replace(/^\.\//, ''))} />
            : !source && !e.etapes?.length && <div className="vide"><p>{t.fiche.guideResteEcrire}</p><a className="bouton" href={`#/modifier/${e.id}`}>{t.fiche.ecrireLeGuide}</a></div>)}
          {readme && <section className="readme">
            <p className="provenance"><Riche de={t.fiche.readmeDe(source!, readme.horsLigne)} avec={[(x) => <button type="button" className="texte" onClick={() => void pont.ouvrir(`https://github.com/${source}`)}>{x}</button>]} /></p>
            <Guide texte={readme.texte} image={imageDistante} lien={lienDistant} prefixe="r-" ouvrirImage={(s) => { const c = cheminDans(readme, s); if (c) ouvrir(c); }} />
          </section>}
          {coffre && lue && <Historique key={lue.version} lue={lue} />}
          <details className="danger">
            <summary>{t.fiche.archiverOuSupprimer}</summary>
            <p>{t.fiche.ficheArchiveeQuitteAccueilMais}</p>
            <button type="button" className="bouton" disabled={!!occupe} onClick={() => void archiver()}>{occupe === 'etat' ? t.fiche.unInstant : e.etat === 'archive' ? t.fiche.remettreEnService : t.fiche.archiver}</button>
            {source && !pont.telephone && <><p>{t.fiche.copieSecoursEnregistreCodeDerniere}</p>
              <button type="button" className="bouton" disabled={!!occupe} onClick={() => void agir('secours', async () => { const n = await secourir(pont, connexion.depot, archive, carte, setOccupe, appliquer); avis(t.fiche.copieSecoursFaiteFichier(n)); })}>{!['', 'etat', 'supprimer'].includes(occupe) ? t.fiche.enCours(occupe === 'secours' ? t.fiche.preparation : occupe) : t.fiche.faireCopieSecours}</button></>}
            <p>{coffre ? t.corbeille.explication(etat!.chiffree!.garde.jours) : t.fiche.suppressionRetireAussiSesGros}</p>
            {coffre ? <button type="button" className="bouton" disabled={!!occupe} onClick={() => void jeter()}>{occupe === 'supprimer' ? t.fiche.suppression : t.corbeille.mettre}</button> : !suppression ? <button type="button" className="bouton" onClick={() => setSuppression(true)}>{t.fiche.supprimerDefinitivement}</button>
              : <form className="confirmer" onSubmit={(x) => { x.preventDefault(); void effacer(); }}>
                <label>{t.fiche.pourConfirmerRecopier(e.titre)}{' '}<input value={nom} onChange={(x) => setNom(x.target.value)} autoFocus autoComplete="off" /></label>
                <div className="actions"><button type="submit" className="bouton rouge" disabled={nom.trim() !== e.titre || !!occupe}>{occupe === 'supprimer' ? t.fiche.suppression : t.fiche.supprimerDefinitivement2}</button><button type="button" className="bouton" onClick={() => { setSuppression(false); setNom(''); }}>{t.fiche.annuler}</button></div>
              </form>}
          </details>
        </div>
        {titres.length > 2 && <nav className="sommaire" aria-label={t.fiche.dansCeGuide}><h2>{t.fiche.dansCeGuide}</h2><ul>{titres.map(([p, t], i) => <li key={i}><button type="button" onClick={() => document.getElementById(p + ancre(t))?.scrollIntoView({ behavior: 'smooth' })}>{t}</button></li>)}</ul></nav>}
      </div>
      {partage && lue && <Partager e={e} lue={lue} guide={lue.guide} readme={readme} fermer={() => setPartage(false)} />}
    </main>
  );
}

/** Les étapes d'une fiche, à cocher. */
function Suite({ id, etapes }: { id: string; etapes: Etape[] }) {
  const [coche, cocher] = useCoches(id), i = useInstalles(etapes), toutes = etapes.flatMap((e) => e.fiches);
  return <section className="suite"><Avancee faites={toutes.filter((f) => coche(f) || i.present(f)).length} total={toutes.length} i={i} /><Etapes etapes={etapes} coche={coche} cocher={cocher} present={i.present} /></section>;
}

function Obtenir({ e, lue, depot, probleme }: { e: Entree; lue: Lue | null; depot: Depot | null; probleme: string }) {
  const { pont, archive, coffre, avis, connexion } = useBabel();
  const [releases, setReleases] = useState<Map<string, Release | null>>(new Map());
  const [secours, setSecours] = useState<Release | null>(null);
  const [vue3d, setVue3d] = useState(false);
  const s = e.source;
  const modeles = (lue?.fichiers ?? []).filter((f) => estModele(f.nom)).map((f) => ({ nom: f.nom.split('/').pop()!, url: archive.adresse(e, f) }));
  const joints = (l: Joint[]) => <ul className="fichiers">{l.map((f) => <Fichier key={f.nom} id={`f-${e.id}-${f.nom}`} nom={f.nom.split('/').pop()!} taille={f.taille} origine={archive.origine(e, f)} />)}</ul>;
  useEffect(() => {
    if (s.type !== 'fichiers' || !s.fichiers) return;
    let vivant = true;
    void Promise.all([...new Set(s.fichiers.map((f) => f.release))].map(async (t) => [t, await releaseParNom(pont, connexion.depot, t).catch(() => null)] as const)).then((l) => { if (vivant) setReleases(new Map(l)); });
    return () => { vivant = false; };
  }, [pont, s, connexion.depot]);
  useEffect(() => { if (s.type === 'github' && !coffre) void releaseParNom(pont, connexion.depot, `secours-${e.id}`).then(setSecours, () => {}); }, [pont, s, e.id, connexion.depot, coffre]);
  const ouvrir = (u: string) => void pont.ouvrir(u).catch((x) => avis(souci(x).message, 'erreur'));
  return (
    <section className="obtenir" id="fichiers">
      {modeles.length > 0 && <button type="button" className="bouton fort" onClick={() => setVue3d(true)}><Box aria-hidden="true" />{t.fiche.voirEn3d}</button>}
      {vue3d && <Visualiseur modeles={modeles} fermer={() => setVue3d(false)} />}
      {s.type === 'winget' && <>
        {pont.telephone ? <p>{t.fiche.installePcAvecCommande}</p> : <button type="button" className="bouton fort" onClick={() => void pont.wingetInstaller([s.id]).then(() => avis(t.fiche.installationContinueDansFenetrePowershell), (x) => avis(souci(x).message, 'erreur'))}>{t.fiche.installer}</button>}
        <p className="commande"><code>{`winget install --id ${s.id} -e`}</code><Copier texte={`winget install --id ${s.id} -e`} /></p>
        {s.lien && <button type="button" className="bouton" onClick={() => ouvrir(s.lien!)}>{t.fiche.siteOfficiel}</button>}
      </>}
      {s.type === 'lien' && <><button type="button" className="bouton fort" onClick={() => ouvrir(s.url)}>{t.fiche.ouvrirLeSite}</button><p className="adresse">{new URL(s.url).hostname}</p></>}
      {s.type !== 'github' && 'depot' in s && s.depot && <><button type="button" className="bouton" onClick={() => ouvrir(`https://github.com/${s.depot}`)}>{t.fiche.voirSurGithub}</button>{probleme && <p className="erreur">{probleme}</p>}</>}
      {s.type === 'github' && <>
        {probleme && <p className="erreur">{probleme}</p>}
        {depot?.version?.assets.length ? <>
          <p>{t.fiche.version(depot.version.tag_name.replace(/^v/, ''), depot.version.published_at ? jour(depot.version.published_at) : '')}</p>
          <ul className="fichiers">{depot.version.assets.map((a) => <Fichier key={a.id} id={`a-${a.id}`} nom={a.name} taille={a.size} sha256={a.digest ?? null} origine={{ type: 'release', depot: s.depot, fichier: a.id }} />)}</ul>
        </> : depot && <p>{t.fiche.aucuneVersionPreteInstallerCode}</p>}
        {depot && <ul className="fichiers"><Fichier id={`s-${e.id}`} nom={`${s.depot.split('/')[1]}-code-source.zip`} affiche={t.fiche.codeSource} origine={{ type: 'source', depot: s.depot }} /></ul>}
        <button type="button" className="bouton" onClick={() => ouvrir(`https://github.com/${s.depot}`)}>{t.fiche.voirSurGithub}</button>
        {depot?.archived && <p>{t.fiche.sonAuteurArchiveDepotIl}</p>}
        {secours && secours.assets.length > 0 && <details><summary>{t.fiche.copieDeSecours}</summary><ul className="fichiers">{secours.assets.map((a) => <Fichier key={a.id} id={`c-${a.id}`} nom={a.name} taille={a.size} sha256={a.digest ?? null} origine={{ type: 'release', depot: connexion.depot, fichier: a.id }} />)}</ul></details>}
      </>}
      {s.type === 'fichiers' && s.fichiers && <ul className="fichiers">{s.fichiers.map((f) => { const r = releases.get(f.release), a = r?.assets.find((x) => x.name === f.nom);
        return <Fichier key={f.nom} id={`r-${f.release}-${f.nom}`} nom={f.nom} taille={f.taille} sha256={f.sha256} origine={a ? { type: 'release', depot: connexion.depot, fichier: a.id } : null} absent={releases.has(f.release) && !a} />; })}</ul>}
      {!!lue?.fichiers.length && joints(lue.fichiers)}
      {!!lue?.secours.length && <details><summary>{t.fiche.copieDeSecours}</summary>{joints(lue.secours)}</details>}
    </section>
  );
}

function Fichier({ id, nom, affiche, taille, sha256, origine, absent }: { id: string; nom: string; affiche?: string; taille?: number; sha256?: string | null; origine: Origine | null; absent?: boolean }) {
  const { pont, avancements, transferer } = useBabel();
  const a = avancements[id];
  return (
    <li>
      <span className="fichier-nom">{affiche ?? nom}</span>
      <span className="fichier-taille">{a ? t.fiche.recu(octets(a.recu), a.total ? octets(a.total) : '') : absent ? t.fiche.absentDesReleases : taille ? octets(taille) : ''}</span>
      {a ? <button type="button" className="bouton petit" onClick={() => void pont.annuler(id)} aria-label={t.fiche.annulerTelechargement(nom)}>{t.fiche.annuler}</button>
        : <button type="button" className="bouton petit" disabled={!origine} onClick={() => void transferer(id, () => pont.telecharger({ id, origine: origine!, nom, sha256: sha256 ?? null, taille: taille ?? null }), t.fiche.estDansTelechargements(nom))} aria-label={t.fiche.telecharger(nom)}>{t.fiche.telecharger2}</button>}
      {a && <progress {...(a.total ? { value: a.recu, max: a.total } : {})} aria-label={t.fiche.telechargementDe(nom)} />}
    </li>
  );
}
