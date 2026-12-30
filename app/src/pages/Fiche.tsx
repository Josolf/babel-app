import { Box, Pencil, Share2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { decouper } from '../../../noyau/fiche.ts';
import { ancre } from '../../../noyau/index.ts';
import { infosCategorie } from '../../../noyau/categories.ts';
import { type Entree, depotDe } from '../../../noyau/types.ts';
import { useBabel, useImages } from '../contexte.tsx';
import { cheminDans, imagesDuReadme, lireReadme, type Readme } from '../coeur/distant.ts';
import { jour, mois, octets } from '../coeur/format.ts';
import { changerEtat, supprimer } from '../coeur/operations.ts';
import { secourir } from '../coeur/partage.ts';
import { demander, souci, type Origine } from '../coeur/pont.ts';
import { dernierRelease, nettoyerRelease, releaseParNom, type Release } from '../coeur/releases.ts';
import { Galerie, type Vue } from '../pieces/Galerie.tsx';
import { Copier, Guide, sommaire } from '../pieces/Guide.tsx';
import { salleDe } from '../../../noyau/salles.ts';
import { DECORS, Vignette } from '../pieces/Decor.tsx';
import { Icone } from '../pieces/Icone.tsx';
import { estModele, Visualiseur } from '../pieces/Visualiseur.tsx';
import { Partager } from '../pieces/Partager.tsx';
import { aller, versRecherche } from '../route.ts';

interface Depot { description: string | null; private: boolean; pushed_at?: string; archived?: boolean; version: Release | null }

export function Fiche({ id }: { id: string }) {
  const { etat } = useBabel();
  const e = etat!.catalogue.entrees.find((x) => x.id === id);
  if (!e) return <main className="vide"><Vignette salle="archives" /><h1>Fiche introuvable</h1><p>« {id} » n'est pas dans l'archive. Elle a peut-être été supprimée ou renommée.</p><a className="bouton" href="#/">Retour à l'accueil</a></main>;
  return <Page key={e.id} e={e} />;
}

function Page({ e }: { e: Entree }) {
  const { pont, etat, connexion, avis, appliquer } = useBabel();
  const image = useImages();
  const [guide, setGuide] = useState<string | null>(null);
  const [readme, setReadme] = useState<Readme | null>(null);
  const [depot, setDepot] = useState<Depot | null>(null);
  const [probleme, setProbleme] = useState('');
  const [distance, setDistance] = useState('');
  const [plein, setPlein] = useState<number | null>(null);
  const [partage, setPartage] = useState(false);
  const [occupe, setOccupe] = useState('');
  const [suppression, setSuppression] = useState(false);
  const [nom, setNom] = useState('');
  const sha = etat!.arbre.get(`${e.categorie}/${e.id}/README.md`)?.sha;
  const source = depotDe(e.source);

  useEffect(() => { document.title = `${e.titre} - Babel`; window.scrollTo(0, 0); return () => { document.title = 'Babel'; }; }, [e.titre]);
  useEffect(() => {
    if (!sha) { setProbleme('Le texte de cette fiche est introuvable.'); return; }
    let vivant = true;
    pont.texte(sha, connexion.depot).then((t) => { if (vivant) { setGuide(decouper(t).guide); setProbleme(''); } }, (x) => { if (vivant) setProbleme(souci(x).genre === 'hors_ligne' ? "Cette fiche n'a pas encore été ouverte ici : son guide demande une connexion." : souci(x).message); });
    return () => { vivant = false; };
  }, [pont, sha, connexion.depot]);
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
        if (vivant) setDistance(s.genre === 'introuvable' ? `Le dépôt ${source} est introuvable. Il a été supprimé ou renommé, ou il est privé et le jeton n'y a pas accès.` : s.genre === 'hors_ligne' ? 'Le guide de ce dépôt demande une connexion.' : s.message);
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
    const m = /(?:^|\/)([a-z0-9-]+)\/?(?:README\.md)?(?:#.*)?$/.exec(h);
    if (h.startsWith('../') && m) return aller(`fiche/${m[1]}`);
    const f = document.getElementById('fichiers'); if (f) f.scrollIntoView({ behavior: 'smooth' });
  }, [pont, avis]);
  const lienDistant = useCallback((h: string) => {
    const c = cheminDans(readme!, h);
    void pont.ouvrir(c !== null && !/^https?:/i.test(h) ? `https://github.com/${readme!.depot}/blob/HEAD/${c}` : h).catch((x) => avis(souci(x).message, 'erreur'));
  }, [pont, readme, avis]);
  const imageGuide = useCallback((s: string) => image(e, decodeURIComponent(s).replace(/^(\.\/)?images\//, '')), [image, e]);
  const imageDistante = useCallback((s: string) => { const c = cheminDans(readme!, s), n = c ? readme!.arbre.get(c) : undefined; return n && c ? pont.urlImage(n.sha, c, readme!.depot) : null; }, [readme, pont]);

  const agir = async (quoi: string, faire: () => Promise<void>) => { setOccupe(quoi); try { await faire(); } catch (x) { avis(souci(x).message, 'erreur'); } finally { setOccupe(''); } };
  const archiver = () => agir('etat', async () => { appliquer(await changerEtat(pont, connexion.depot, e, e.etat === 'archive' ? 'actif' : 'archive')); avis(e.etat === 'archive' ? 'La fiche est de nouveau en service.' : 'La fiche est archivée. Elle reste consultable avec le filtre « Archivées ».'); });
  const effacer = () => agir('supprimer', async () => {
    const i = await supprimer(pont, connexion.depot, e, nom);
    await nettoyerRelease(pont, connexion.depot, e.id, []).catch(() => avis("La fiche est supprimée, mais ses gros fichiers sont restés dans les Releases de GitHub.", 'erreur'));
    aller(''); appliquer(i); avis(`« ${e.titre} » est supprimée.`);
  });
  const titres = [...(guide ? sommaire(guide).map((t) => ['g-', t] as const) : []), ...(readme ? sommaire(readme.texte).map((t) => ['r-', t] as const) : [])];
  const vieille = e.verifie_le && mois(e.verifie_le) > 12;

  return (
    <main className="fiche">
      <header className="fiche-tete">
        <div>
          <p><a href={`#/${versRecherche({ categorie: e.categorie })}`}><Icone de={e.categorie} />{infosCategorie(e.categorie, etat!.catalogue).nom}</a></p>
          <h1>{e.titre}</h1>
        </div>
        <div className="actions">
          {!pont.telephone && <button type="button" className="bouton" onClick={() => setPartage(true)} disabled={guide === null}><Share2 aria-hidden="true" />Partager</button>}
          <a className="bouton" href={`#/modifier/${e.id}`}><Pencil aria-hidden="true" />Modifier</a>
        </div>
      </header>
      <div className="fiche-haut">
        {vues.length ? <Galerie vues={vues} ouverte={plein} ouvrir={setPlein} /> : <div className="sans-image"><img className="couverture" src={DECORS[salleDe(e)]} alt="" /><p>{source && !readme && !distance ? 'Lecture du dépôt…' : 'Pas encore de capture.'}</p></div>}
        <aside>
          <p className="fiche-resume">{e.resume}</p>
          {(e.etat !== 'actif' || e.manques.length > 0 || vieille) && <ul className="etats">
            {e.etat === 'archive' && <li>Fiche archivée</li>}
            {e.etat === 'en-pause' && <li>Outil en pause</li>}
            {e.manques.length > 0 && <li>À compléter : {e.manques.join(', ')}</li>}
            {vieille && <li>Pas vérifiée depuis plus d'un an</li>}
          </ul>}
          <Obtenir e={e} depot={depot} probleme={distance} />
          <dl className="infos">
            {e.etiquettes.length > 0 && <><dt>Étiquettes</dt><dd className="etiquettes">{e.etiquettes.map((t) => <a key={t} href={`#/${versRecherche({ etiquette: t })}`}>{t}</a>)}</dd></>}
            {e.licence && <><dt>Licence</dt><dd>{e.licence}</dd></>}
            {e.verifie_le && <><dt>Vérifiée le</dt><dd>{jour(e.verifie_le)}</dd></>}
            {e.voir_aussi.length > 0 && <><dt>Voir aussi</dt><dd>{e.voir_aussi.map((v, i) => <span key={v}>{i ? ', ' : ''}<a href={`#/fiche/${v}`}>{etat!.catalogue.entrees.find((x) => x.id === v)?.titre ?? v}</a></span>)}</dd></>}
          </dl>
        </aside>
      </div>
      <div className="fiche-corps">
        <div className="fiche-texte">
          {probleme && <p className="erreur" role="alert">{probleme}</p>}
          {guide === null && !probleme && <p role="status">Lecture du guide…</p>}
          {guide !== null && (guide.replace(/<!--[\s\S]*?-->/g, '').replace(/^#.*$/gm, '').trim()
            ? <Guide texte={guide} image={imageGuide} lien={lien} ouvrirImage={(s) => ouvrir(decodeURIComponent(s).replace(/^\.\//, ''))} />
            : !source && <div className="vide"><p>Le guide reste à écrire.</p><a className="bouton" href={`#/modifier/${e.id}`}>Écrire le guide</a></div>)}
          {readme && <section className="readme">
            <p className="provenance">README de <button type="button" className="texte" onClick={() => void pont.ouvrir(`https://github.com/${source}`)}>{source}</button>, {readme.horsLigne ? 'dernière version lue ici' : 'à jour'}</p>
            <Guide texte={readme.texte} image={imageDistante} lien={lienDistant} prefixe="r-" ouvrirImage={(s) => { const c = cheminDans(readme, s); if (c) ouvrir(c); }} />
          </section>}
          <details className="danger">
            <summary>Archiver ou supprimer</summary>
            <p>Une fiche archivée quitte l'accueil mais reste consultable.</p>
            <button type="button" className="bouton" disabled={!!occupe} onClick={() => void archiver()}>{occupe === 'etat' ? 'Un instant…' : e.etat === 'archive' ? 'Remettre en service' : 'Archiver'}</button>
            {source && !pont.telephone && <><p>La copie de secours enregistre le code et la dernière version de ce dépôt dans l'archive, au cas où il disparaîtrait.</p>
              <button type="button" className="bouton" disabled={!!occupe} onClick={() => void agir('secours', async () => { const n = await secourir(pont, connexion.depot, e, setOccupe); avis(`Copie de secours faite : ${n} fichier${n > 1 ? 's' : ''}.`); })}>{occupe.startsWith('Copie') || occupe === 'secours' ? `${occupe === 'secours' ? 'Préparation' : occupe}…` : 'Faire une copie de secours'}</button></>}
            <p>La suppression retire aussi ses gros fichiers, sans retour possible depuis l'app.</p>
            {!suppression ? <button type="button" className="bouton" onClick={() => setSuppression(true)}>Supprimer définitivement…</button>
              : <form className="confirmer" onSubmit={(x) => { x.preventDefault(); void effacer(); }}>
                <label>Pour confirmer, recopier « {e.titre} » <input value={nom} onChange={(x) => setNom(x.target.value)} autoFocus autoComplete="off" /></label>
                <div className="actions"><button type="submit" className="bouton rouge" disabled={nom.trim() !== e.titre || !!occupe}>{occupe === 'supprimer' ? 'Suppression…' : 'Supprimer définitivement'}</button><button type="button" className="bouton" onClick={() => { setSuppression(false); setNom(''); }}>Annuler</button></div>
              </form>}
          </details>
        </div>
        {titres.length > 2 && <nav className="sommaire" aria-label="Dans ce guide"><h2>Dans ce guide</h2><ul>{titres.map(([p, t], i) => <li key={i}><button type="button" onClick={() => document.getElementById(p + ancre(t))?.scrollIntoView({ behavior: 'smooth' })}>{t}</button></li>)}</ul></nav>}
      </div>
      {partage && guide !== null && <Partager e={e} guide={guide} readme={readme} fermer={() => setPartage(false)} />}
    </main>
  );
}

function Obtenir({ e, depot, probleme }: { e: Entree; depot: Depot | null; probleme: string }) {
  const { pont, etat, avis, connexion } = useBabel();
  const [releases, setReleases] = useState<Map<string, Release | null>>(new Map());
  const [secours, setSecours] = useState<Release | null>(null);
  const [vue3d, setVue3d] = useState(false);
  const s = e.source;
  const modeles = e.fichiers.flatMap((f) => { const n = etat!.arbre.get(`${e.categorie}/${e.id}/fichiers/${f.nom}`); return n && estModele(f.nom) ? [{ nom: f.nom.split('/').pop()!, url: pont.urlImage(n.sha, f.nom) }] : []; });
  useEffect(() => {
    if (s.type !== 'fichiers' || !s.fichiers) return;
    let vivant = true;
    void Promise.all([...new Set(s.fichiers.map((f) => f.release))].map(async (t) => [t, await releaseParNom(pont, connexion.depot, t).catch(() => null)] as const)).then((l) => { if (vivant) setReleases(new Map(l)); });
    return () => { vivant = false; };
  }, [pont, s, connexion.depot]);
  useEffect(() => { if (s.type === 'github') void releaseParNom(pont, connexion.depot, `secours-${e.id}`).then(setSecours, () => {}); }, [pont, s, e.id, connexion.depot]);
  const ouvrir = (u: string) => void pont.ouvrir(u).catch((x) => avis(souci(x).message, 'erreur'));
  return (
    <section className="obtenir" id="fichiers">
      {modeles.length > 0 && <button type="button" className="bouton fort" onClick={() => setVue3d(true)}><Box aria-hidden="true" />Voir en 3D</button>}
      {vue3d && <Visualiseur modeles={modeles} fermer={() => setVue3d(false)} />}
      {s.type === 'winget' && <>
        {pont.telephone ? <p>S'installe sur un PC, avec cette commande :</p> : <button type="button" className="bouton fort" onClick={() => void pont.wingetInstaller([s.id]).then(() => avis("L'installation continue dans la fenêtre PowerShell."), (x) => avis(souci(x).message, 'erreur'))}>Installer</button>}
        <p className="commande"><code>winget install --id {s.id} -e</code><Copier texte={`winget install --id ${s.id} -e`} /></p>
        {s.lien && <button type="button" className="bouton" onClick={() => ouvrir(s.lien!)}>Site officiel</button>}
      </>}
      {s.type === 'lien' && <><button type="button" className="bouton fort" onClick={() => ouvrir(s.url)}>Ouvrir le site</button><p className="adresse">{new URL(s.url).hostname}</p></>}
      {s.type !== 'github' && 'depot' in s && s.depot && <><button type="button" className="bouton" onClick={() => ouvrir(`https://github.com/${s.depot}`)}>Voir sur GitHub</button>{probleme && <p className="erreur">{probleme}</p>}</>}
      {s.type === 'github' && <>
        {probleme && <p className="erreur">{probleme}</p>}
        {depot?.version?.assets.length ? <>
          <p>Version {depot.version.tag_name.replace(/^v/, '')}{depot.version.published_at && `, du ${jour(depot.version.published_at)}`}</p>
          <ul className="fichiers">{depot.version.assets.map((a) => <Fichier key={a.id} id={`a-${a.id}`} nom={a.name} taille={a.size} sha256={a.digest ?? null} origine={{ type: 'release', depot: s.depot, fichier: a.id }} />)}</ul>
        </> : depot && <p>Aucune version prête à installer. Le code source se télécharge ci-dessous.</p>}
        {depot && <ul className="fichiers"><Fichier id={`s-${e.id}`} nom={`${s.depot.split('/')[1]}-code-source.zip`} affiche="Code source" origine={{ type: 'source', depot: s.depot }} /></ul>}
        <button type="button" className="bouton" onClick={() => ouvrir(`https://github.com/${s.depot}`)}>Voir sur GitHub</button>
        {depot?.archived && <p>Son auteur a archivé ce dépôt : il n'évolue plus.</p>}
        {secours && secours.assets.length > 0 && <details><summary>Copie de secours</summary><ul className="fichiers">{secours.assets.map((a) => <Fichier key={a.id} id={`c-${a.id}`} nom={a.name} taille={a.size} sha256={a.digest ?? null} origine={{ type: 'release', depot: connexion.depot, fichier: a.id }} />)}</ul></details>}
      </>}
      {s.type === 'fichiers' && s.fichiers && <ul className="fichiers">{s.fichiers.map((f) => { const r = releases.get(f.release), a = r?.assets.find((x) => x.name === f.nom);
        return <Fichier key={f.nom} id={`r-${f.release}-${f.nom}`} nom={f.nom} taille={f.taille} sha256={f.sha256} origine={a ? { type: 'release', depot: connexion.depot, fichier: a.id } : null} absent={releases.has(f.release) && !a} />; })}</ul>}
      {e.fichiers.length > 0 && <ul className="fichiers">{e.fichiers.map((f) => { const n = etat!.arbre.get(`${e.categorie}/${e.id}/fichiers/${f.nom}`); return <Fichier key={f.nom} id={`f-${e.id}-${f.nom}`} nom={f.nom.split('/').pop()!} taille={f.taille} origine={n ? { type: 'blob', sha: n.sha } : null} />; })}</ul>}
    </section>
  );
}

function Fichier({ id, nom, affiche, taille, sha256, origine, absent }: { id: string; nom: string; affiche?: string; taille?: number; sha256?: string | null; origine: Origine | null; absent?: boolean }) {
  const { pont, avancements, transferer } = useBabel();
  const a = avancements[id];
  return (
    <li>
      <span className="fichier-nom">{affiche ?? nom}</span>
      <span className="fichier-taille">{a ? `${octets(a.recu)}${a.total ? ` sur ${octets(a.total)}` : ''}` : absent ? 'Absent des Releases' : taille ? octets(taille) : ''}</span>
      {a ? <button type="button" className="bouton petit" onClick={() => void pont.annuler(id)} aria-label={`Annuler le téléchargement de ${nom}`}>Annuler</button>
        : <button type="button" className="bouton petit" disabled={!origine} onClick={() => void transferer(id, () => pont.telecharger({ id, origine: origine!, nom, sha256: sha256 ?? null, taille: taille ?? null }), `${nom} est dans Téléchargements.`)} aria-label={`Télécharger ${nom}`}>Télécharger</button>}
      {a && <progress {...(a.total ? { value: a.recu, max: a.total } : {})} aria-label={`Téléchargement de ${nom}`} />}
    </li>
  );
}
