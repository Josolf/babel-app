import { Riche } from './Riche.tsx';
import { t } from '../../../noyau/textes.ts';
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
      avis(t.partager.pdfEnregistreDansTelechargements, 'info', { nom: t.partager.montrer, faire: () => void pont.montrer(chemin) });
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
    await transferer(`export-${e.id}`, () => pont.exporter({ id: `export-${e.id}`, page, pieces, nom: `${nom}.zip` }), t.partager.zipEnregistreDansTelechargements);
  }

  async function publierLien() {
    setErreur(''); setACreer(false); setOccupe(t.partager.preparation);
    try {
      const l = await partager(pont, connexion.partage, e, { guide, readme: depotPrive ? readme : null, image: (n) => image(e, n), fichiers: source && !depotPrive ? [] : fichiers ?? [] }, setOccupe);
      setLien(l); setConfirme(false);
    } catch (x) { const s = souci(x); setErreur(s.message); setACreer(s.genre === 'depot_absent'); } finally { setOccupe(''); }
  }
  async function retirerLien() {
    setErreur(''); setOccupe(t.partager.retrait);
    try { await retirer(pont, connexion.partage, e.id); setLien(null); avis(t.partager.lienPublicNeMarchePlus); } catch (x) { setErreur(souci(x).message); } finally { setOccupe(''); }
  }
  const envoi = avancements[`partage-${e.id}`];

  return (
    <dialog ref={d} className="boite" aria-labelledby="partager-titre" onClose={fermer} onCancel={(x) => { if (occupe) x.preventDefault(); }}>
      <h2 id="partager-titre">{t.partager.partager(e.titre)}</h2>
      <div className="choix">
        <section>
          <h3>{t.partager.unPdf}</h3>
          <p>{t.partager.presentationGuideImagesSeulFichier(publics.some((l) => l.url) ? t.partager.liensTelechargementYSontCliquables : '')}</p>
          <button type="button" className="bouton" disabled={!!occupe || !fichiers} onClick={() => void pdf()}>{occupe === 'pdf' ? t.partager.creationDuPdf : t.partager.enregistrerEnPdf}</button>
        </section>
        <section>
          <h3>{t.partager.unZipComplet}</h3>
          <p>{t.partager.memePageAvecOuvreDans(fichiers?.length ? t.partager.fichiers(fichiers.length, octets(total)) : t.partager.sesImages)}</p>
          <button type="button" className="bouton" disabled={!!occupe || !fichiers} onClick={() => void zip()}>{t.partager.enregistrerEnZip}</button>
        </section>
        <section>
          <h3>{t.partager.unLienPublic}</h3>
          {lien ? <>
            <p>{t.partager.ficheVisibleParToutePersonne}</p>
            <p className="lien-public"><code>{lien}</code><Copier texte={lien} nom={t.partager.copierLeLien} /></p>
            <div className="actions"><button type="button" className="bouton" disabled={!!occupe} onClick={() => setConfirme(true)}>{t.partager.mettreAJour}</button><button type="button" className="bouton" disabled={!!occupe} onClick={() => void retirerLien()}>{t.partager.retirerLeLien}</button></div>
          </> : <>
            <p><Riche de={t.partager.pageWebAvecGuideSans(connexion.partage, !!fichiers?.length)} avec={[(x) => <code>{x}</code>]} /></p>
            {!confirme && <button type="button" className="bouton" disabled={!!occupe || !fichiers} onClick={() => setConfirme(true)}>{t.partager.creerUnLien}</button>}
          </>}
          {confirme && (
            <div className="confirmer">
              <p><Riche de={t.partager.toutMondePourraVoir(t.partager.guideImageS(e.images.length + (depotPrive && readme ? imagesDuReadme(readme).length : 0), fichiers?.length && !(source && !depotPrive) ? fichiers.map((f) => f.nom).join(', ') : ''))} avec={[(x) => <strong>{x}</strong>]} />{depotPrive && ` ${t.partager.codeSourceDepotPriveReste}`}</p>
              {e.partage === 'prive' && <p>{t.partager.ficheMarqueeCommePrivee}</p>}
              {relire.length > 0 && <ul className="problemes">{relire.slice(0, 8).map((p, i) => <li key={i} className={p.niveau}>{p.ligne ? t.partager.ligne(p.chemin, p.ligne, p.message) : `${p.chemin} : ${p.message}`}</li>)}</ul>}
              <div className="actions"><button type="button" className="bouton fort" disabled={!!occupe || secrets.length > 0} onClick={() => void publierLien()}>{lien ? t.partager.mettreJourPagePublique : t.partager.rendrePublique}</button><button type="button" className="bouton" disabled={!!occupe} onClick={() => setConfirme(false)}>{t.partager.annuler}</button></div>
            </div>
          )}
        </section>
      </div>
      {occupe && occupe !== 'pdf' && <p className="etape" role="status">{t.partager.enCours(occupe, octets(envoi?.recu ?? 0), envoi?.total ? octets(envoi.total) : 0)}</p>}
      {erreur && <p className="erreur" role="alert">{erreur}</p>}
      {aCreer && <p><Riche de={t.partager.creerDepotPublicNomme(connexion.partage.split('/')[1])} avec={[(x) => <code>{x}</code>, (x) => <button type="button" className="texte" onClick={() => void pont.ouvrir(`https://github.com/new?name=${connexion.partage.split('/')[1]}&visibility=public`)}>{x}</button>]} /></p>}
      <div className="actions fin"><button type="button" className="bouton" disabled={!!occupe} onClick={() => d.current?.close()}>{t.partager.fermer}</button></div>
      {impression && createPortal(<div className="impression" ref={papier}><Document e={e} guide={guide} readme={readme} liens={publics} image={(n) => image(e, n)} imageReadme={(c) => { const n = readme?.arbre.get(c); return n ? pont.urlImage(n.sha, c, readme!.depot) : null; }} /></div>, document.body)}
    </dialog>
  );
}
