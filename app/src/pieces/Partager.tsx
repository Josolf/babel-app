import { depotDe } from '../../../noyau/types.ts';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Entree } from '../../../noyau/types.ts';
import { useBabel, useImages } from '../contexte.tsx';
import { imagesDuReadme, type Readme } from '../coeur/distant.ts';
import { octets } from '../coeur/format.ts';
import { aRelire, fichiersDe, lienPublic, listePartagee, partager, retirer, type FichierAPartager } from '../coeur/partage.ts';
import { souci, type Piece } from '../coeur/pont.ts';
import { Document, pageHtml, type LienFichier } from './Document.tsx';
import { Copier } from './Guide.tsx';

const pret = async (n: HTMLElement) => { await Promise.all([...n.querySelectorAll('img')].map((i) => i.decode().catch(() => {}))); await document.fonts.ready; };

export function Partager({ e, guide, readme, fermer }: { e: Entree; guide: string; readme: Readme | null; fermer: () => void }) {
  const { pont, connexion, etat, avis, transferer, avancements } = useBabel();
  const image = useImages();
  const d = useRef<HTMLDialogElement>(null), papier = useRef<HTMLDivElement>(null);
  const [fichiers, setFichiers] = useState<FichierAPartager[] | null>(null);
  const [lien, setLien] = useState<string | null>(null);
  const [depotPrive, setDepotPrive] = useState(false);
  const [impression, setImpression] = useState(false);
  const [confirme, setConfirme] = useState(false);
  const [occupe, setOccupe] = useState('');
  const [erreur, setErreur] = useState('');
  const [aCreer, setACreer] = useState(false);
  const source = depotDe(e.source);

  useEffect(() => { d.current?.showModal(); }, []);
  useEffect(() => {
    let vivant = true;
    void (async () => {
      const [f, l, p] = await Promise.allSettled([fichiersDe(pont, connexion.depot, e, etat!.arbre), listePartagee(pont, connexion.partage), source ? pont.api('GET', `repos/${source}`) : Promise.resolve(null)]);
      if (!vivant) return;
      setFichiers(f.status === 'fulfilled' ? f.value : []);
      if (l.status === 'fulfilled' && l.value.some((x) => x.id === e.id)) setLien(lienPublic(connexion.partage, e.id));
      // Dans le doute, on considère le dépôt comme privé : un lien mort est pire qu'un lien absent.
      setDepotPrive(!!source && !(p.status === 'fulfilled' && p.value?.corps?.private === false));
    })();
    return () => { vivant = false; };
  }, [pont, connexion, e, etat, source]);

  const nom = e.id;
  const total = (fichiers ?? []).reduce((s, f) => s + f.taille, 0);
  const publics: LienFichier[] = (fichiers ?? []).map((f) => ({ nom: f.nom, taille: f.taille,
    ...(lien ? { url: lien } : f.origine.type === 'release' && source && !depotPrive ? { url: `https://github.com/${source}/releases/latest/download/${encodeURIComponent(f.nom)}` } : {}) }));
  const relire = aRelire(guide, depotPrive ? readme : null);
  const secrets = relire.filter((p) => p.niveau === 'erreur');

  async function pdf() {
    setErreur(''); setOccupe('pdf'); setImpression(true);
    try {
      await new Promise((r) => setTimeout(r, 60));
      if (papier.current) await pret(papier.current);
      const chemin = await pont.pdf(`${nom}.pdf`);
      avis('PDF enregistré dans Téléchargements.', 'info', { nom: 'Montrer', faire: () => void pont.montrer(chemin) });
      fermer();
    } catch (x) { setErreur(souci(x).message); } finally { setImpression(false); setOccupe(''); }
  }

  async function zip() {
    const pieces: Piece[] = [];
    for (const i of e.images) { const n = etat!.arbre.get(`${e.categorie}/${e.id}/images/${i.nom}`); if (n) pieces.push({ nom: `images/${i.nom}`, origine: { type: 'blob', sha: n.sha } }); }
    const distantes = new Map<string, string>();
    if (readme) for (const [k, i] of imagesDuReadme(readme).entries()) { const f = `images/readme-${k + 1}.${i.chemin.split('.').pop()}`; distantes.set(i.chemin, f); pieces.push({ nom: f, origine: { type: 'blob', sha: i.sha, depot: readme.depot } }); }
    const vus = new Set<string>();
    const locaux = (fichiers ?? []).map((f) => { let n = f.nom; for (let k = 1; vus.has(n.toLowerCase()); k++) n = `${k}-${f.nom}`; vus.add(n.toLowerCase()); pieces.push({ nom: `fichiers/${n}`, origine: f.origine, ...(f.sha256 ? { sha256: f.sha256 } : {}) }); return { nom: n, taille: f.taille, url: `fichiers/${encodeURIComponent(n)}` }; });
    const page = pageHtml({ e, guide, readme, liens: locaux, image: (n) => (e.images.some((i) => i.nom === n) ? `images/${n}` : null), imageReadme: (c) => distantes.get(c) ?? null });
    fermer();
    await transferer(`export-${e.id}`, () => pont.exporter({ id: `export-${e.id}`, page, pieces, nom: `${nom}.zip` }), 'ZIP enregistré dans Téléchargements.');
  }

  async function publierLien() {
    setErreur(''); setACreer(false); setOccupe('Préparation');
    try {
      const l = await partager(pont, connexion.partage, e, { guide, readme: depotPrive ? readme : null, image: (n) => image(e, n), fichiers: source && !depotPrive ? [] : fichiers ?? [] }, setOccupe);
      setLien(l); setConfirme(false);
    } catch (x) { const s = souci(x); setErreur(s.message); setACreer(s.genre === 'depot_absent'); } finally { setOccupe(''); }
  }
  async function retirerLien() {
    setErreur(''); setOccupe('Retrait');
    try { await retirer(pont, connexion.partage, e.id); setLien(null); avis("Le lien public ne marche plus."); } catch (x) { setErreur(souci(x).message); } finally { setOccupe(''); }
  }
  const envoi = avancements[`partage-${e.id}`];

  return (
    <dialog ref={d} className="boite" aria-labelledby="partager-titre" onClose={fermer} onCancel={(x) => { if (occupe) x.preventDefault(); }}>
      <h2 id="partager-titre">Partager {e.titre}</h2>
      <div className="choix">
        <section>
          <h3>Un PDF</h3>
          <p>La présentation, le guide et les images, en un seul fichier. {publics.some((l) => l.url) ? 'Les liens de téléchargement y sont cliquables.' : ''}</p>
          <button type="button" className="bouton" disabled={!!occupe || !fichiers} onClick={() => void pdf()}>{occupe === 'pdf' ? 'Création du PDF…' : 'Enregistrer en PDF'}</button>
        </section>
        <section>
          <h3>Un ZIP complet</h3>
          <p>La même page, avec {fichiers?.length ? `${fichiers.length} fichier${fichiers.length > 1 ? 's' : ''} (${octets(total)})` : 'ses images'}. S'ouvre dans n'importe quel navigateur.</p>
          <button type="button" className="bouton" disabled={!!occupe || !fichiers} onClick={() => void zip()}>Enregistrer en ZIP</button>
        </section>
        <section>
          <h3>Un lien public</h3>
          {lien ? <>
            <p>Cette fiche est visible par toute personne qui a le lien.</p>
            <p className="lien-public"><code>{lien}</code><Copier texte={lien} nom="Copier le lien" /></p>
            <div className="actions"><button type="button" className="bouton" disabled={!!occupe} onClick={() => setConfirme(true)}>Mettre à jour</button><button type="button" className="bouton" disabled={!!occupe} onClick={() => void retirerLien()}>Retirer le lien</button></div>
          </> : <>
            <p>Une page web avec le guide{fichiers?.length ? ' et les téléchargements' : ''}, sans compte GitHub. Copiée dans le dépôt public <code>{connexion.partage}</code>.</p>
            {!confirme && <button type="button" className="bouton" disabled={!!occupe || !fichiers} onClick={() => setConfirme(true)}>Créer un lien…</button>}
          </>}
          {confirme && (
            <div className="confirmer">
              <p><strong>Tout le monde pourra voir :</strong> le guide, {e.images.length + (depotPrive && readme ? imagesDuReadme(readme).length : 0)} image(s){fichiers?.length && !(source && !depotPrive) ? ` et ${fichiers.map((f) => f.nom).join(', ')}` : ''}. {depotPrive ? 'Le code source du dépôt privé reste privé, mais son README sera copié.' : ''}</p>
              {e.partage === 'prive' && <p>Cette fiche est marquée comme privée.</p>}
              {relire.length > 0 && <ul className="problemes">{relire.slice(0, 8).map((p, i) => <li key={i} className={p.niveau}>{p.chemin}, ligne {p.ligne} : {p.message}</li>)}</ul>}
              <div className="actions"><button type="button" className="bouton fort" disabled={!!occupe || secrets.length > 0} onClick={() => void publierLien()}>{lien ? 'Mettre à jour la page publique' : 'Rendre publique'}</button><button type="button" className="bouton" disabled={!!occupe} onClick={() => setConfirme(false)}>Annuler</button></div>
            </div>
          )}
        </section>
      </div>
      {occupe && occupe !== 'pdf' && <p className="etape" role="status">{occupe}{envoi?.total ? ` (${octets(envoi.recu)} sur ${octets(envoi.total)})` : ''}…</p>}
      {erreur && <p className="erreur" role="alert">{erreur}</p>}
      {aCreer && <p>Créer un dépôt public nommé <code>{connexion.partage.split('/')[1]}</code> avec un README, puis donner au jeton l'accès à ce dépôt. <button type="button" className="texte" onClick={() => void pont.ouvrir(`https://github.com/new?name=${connexion.partage.split('/')[1]}&visibility=public`)}>Ouvrir la page de création</button></p>}
      <div className="actions fin"><button type="button" className="bouton" disabled={!!occupe} onClick={() => d.current?.close()}>Fermer</button></div>
      {impression && createPortal(<div className="impression" ref={papier}><Document e={e} guide={guide} readme={readme} liens={publics} image={(n) => image(e, n)} imageReadme={(c) => { const n = readme?.arbre.get(c); return n ? pont.urlImage(n.sha, c, readme!.depot) : null; }} /></div>, document.body)}
    </dialog>
  );
}
