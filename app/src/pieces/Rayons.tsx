import { useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { estDans, infosCategorie, lignee, listeCategories, parentDe } from '../../../noyau/categories.ts';
import { identifiant } from '../../../noyau/recherche.ts';
import { t } from '../../../noyau/textes.ts';
import type { Catalogue, Entree } from '../../../noyau/types.ts';
import { useBabel } from '../contexte.tsx';
import { souci } from '../coeur/pont.ts';
import { aller, versRecherche } from '../route.ts';
import { Icone } from './Icone.tsx';

const lien = (c: string) => `#/${versRecherche({ categorie: c })}`;

/** « Jeux > Mods > Minecraft », chaque niveau menant à son rayon. */
export function Chemin({ de, dernier = true }: { de: string; dernier?: boolean }) {
  const { etat } = useBabel(), l = lignee(de), niveaux = dernier ? l : l.slice(0, -1);
  if (!niveaux.length) return null;
  return <nav className="chemin" aria-label={t.rayon.chemin}><Icone de={de} /><ol>{niveaux.map((c) => <li key={c}><a href={lien(c)}>{infosCategorie(c, etat!.catalogue).nom}</a></li>)}</ol></nav>;
}

/** Combien de fiches dans chaque rayon, sous-rayons compris. */
export function compter(entrees: Entree[]): Map<string, number> {
  const n = new Map<string, number>();
  for (const e of entrees) for (const c of lignee(e.categorie)) n.set(c, (n.get(c) ?? 0) + 1);
  return n;
}

/** Le menu de l'accueil, dont les rayons se déplient. */
export function MenuRayons({ catalogue, nombres }: { catalogue: Catalogue; nombres: Map<string, number> }) {
  const [ouverts, setOuverts] = useState<ReadonlySet<string>>(new Set()), liste = listeCategories(catalogue);
  const niveau = (parent: string) => liste.filter((c) => parentDe(c) === parent && (parent ? true : nombres.get(c))).map((c) => {
    const nom = infosCategorie(c, catalogue).nom, enfants = liste.some((x) => parentDe(x) === c), ouvert = ouverts.has(c);
    return <li key={c}>
      <div className="menu-rayon">
        <a href={lien(c)}><Icone de={c} />{nom}<span>{nombres.get(c) ?? 0}</span></a>
        {enfants && <button type="button" aria-expanded={ouvert} aria-label={ouvert ? t.rayon.plier(nom) : t.rayon.deplier(nom)} onClick={() => setOuverts((o) => { const n = new Set(o); if (!n.delete(c)) n.add(c); return n; })}>{ouvert ? <ChevronDown aria-hidden="true" /> : <ChevronRight aria-hidden="true" />}</button>}
      </div>
      {enfants && ouvert && <ul>{niveau(c)}</ul>}
    </li>;
  });
  return <>{niveau('')}</>;
}

/** Le nom d'un rayon dans une liste déroulante, décalé selon sa profondeur. */
export const nomDecale = (c: string, catalogue: Catalogue) => '\u2003'.repeat(c.split('/').length - 1) + infosCategorie(c, catalogue).nom;

export function SousRayons({ de }: { de: string }) {
  const { etat } = useBabel(), c = etat!.catalogue, enfants = listeCategories(c).filter((x) => parentDe(x) === de), n = compter(c.entrees.filter((e) => e.etat !== 'archive'));
  if (!enfants.length) return null;
  return <nav className="sous-rayons" aria-label={t.rayon.sousRayons}>{enfants.map((x) => <a key={x} href={lien(x)}><Icone de={x} />{infosCategorie(x, c).nom}<span>{n.get(x) ?? 0}</span></a>)}</nav>;
}

/** Renommer un rayon, ou le déplacer avec tout ce qu'il contient. */
export function ModifierRayon({ de }: { de: string }) {
  const { etat, coffre, appliquer, avis } = useBabel(), c = etat!.catalogue, infos = infosCategorie(de, c);
  const [ouvert, setOuvert] = useState(false), [nom, setNom] = useState(infos.nom), [phrase, setPhrase] = useState(infos.phrase), [dans, setDans] = useState(parentDe(de)), [occupe, setOccupe] = useState(false), [erreur, setErreur] = useState('');
  if (!ouvert) return <button type="button" className="texte" onClick={() => setOuvert(true)}>{t.rayon.gerer}</button>;
  const enregistrer = async () => {
    setOccupe(true); setErreur('');
    try {
      // Sans nouvel emplacement, son adresse ne change pas : seul le nom affiché change.
      const vers = dans === parentDe(de) ? de : [dans, de.split('/').pop()!].filter(Boolean).join('/');
      if (vers !== de && listeCategories(c).includes(vers)) return setErreur(t.rayon.dejaPris);
      appliquer(await coffre!.deplacerRayon(de, vers, { nom: nom.trim(), phrase: phrase.trim().replace(/\.$/, '') }));
      avis(t.rayon.change); setOuvert(false); aller(versRecherche({ categorie: vers }), true);
    } catch (x) { setErreur(souci(x).message); } finally { setOccupe(false); }
  };
  return <form className="confirmer champs" onSubmit={(e) => { e.preventDefault(); void enregistrer(); }}>
    <label>{t.rayon.nom}{' '}<input value={nom} onChange={(e) => setNom(e.target.value)} autoFocus /></label>
    <label>{t.rayon.phrase}{' '}<input value={phrase} onChange={(e) => setPhrase(e.target.value)} /></label>
    <label className="large">{t.rayon.deplacer}{' '}<select value={dans} onChange={(e) => setDans(e.target.value)}><option value="">{t.rayon.aucun}</option>{listeCategories(c).filter((x) => !estDans(x, de)).map((x) => <option key={x} value={x}>{nomDecale(x, c)}</option>)}</select></label>
    {erreur && <p className="erreur large" role="alert">{erreur}</p>}
    <div className="actions large"><button type="submit" className="bouton fort" disabled={occupe || !identifiant(nom)}>{t.rayon.enregistrer}</button><button type="button" className="bouton" disabled={occupe} onClick={() => setOuvert(false)}>{t.rayon.annuler}</button></div>
  </form>;
}
