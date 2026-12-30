import { CircleDashed, Library, Route } from 'lucide-react';
import { useMemo } from 'react';
import { infosCategorie, listeCategories } from '../../../noyau/categories.ts';
import { useBabel } from '../contexte.tsx';
import { Carte } from '../pieces/Carte.tsx';
import { Icone } from '../pieces/Icone.tsx';
import { MaTour, useImageTour, useTour } from '../pieces/Tour.tsx';
import { versRecherche } from '../route.ts';
import { useCoches } from './Parcours.tsx';

const PAR_RAYON = 12;

export function Accueil() {
  const { etat } = useBabel();
  const c = etat!.catalogue;
  const visibles = useMemo(() => c.entrees.filter((e) => e.etat !== 'archive'), [c]);
  const [coches] = useCoches();
  const { style, chroma, moment } = useTour(), tour = useImageTour(style, chroma, moment);
  const incompletes = visibles.filter((e) => e.manques.length).length;
  const rayons = listeCategories(c).map((cat) => ({ cat, fiches: visibles.filter((e) => e.categorie === cat) })).filter((r) => r.fiches.length);
  const aRemplir = listeCategories(c).filter((cat) => !rayons.some((r) => r.cat === cat));

  if (!visibles.length) return (
    <main className="vide">
      <MaTour className="illustre" />
      <h1>La bibliothèque est vide</h1>
      <p>Une procédure, un logiciel, un modèle 3D, une liste, une idée : tout ce qui servira un jour a sa place ici.</p>
      <a className="bouton fort" href="#/nouveau">Ajouter une première fiche</a>
    </main>
  );
  return (
    <main>
    <section className="accueil-tete" style={{ backgroundImage: tour && `url(${tour})` }}>
      <h1>Ma bibliothèque</h1>
      <p>{visibles.length} fiches pour garder et retrouver tout ce qui m'est utile.</p>
      {c.parcours.length > 0 && <nav className="parcours-liens" aria-label="Parcours">{c.parcours.map((p) => {
        const f = p.etapes.flatMap((e) => e.fiches), faites = f.filter((id) => coches[`${p.id}/${id}`]).length;
        return <a key={p.id} href={`#/parcours/${p.id}`}><Route aria-hidden="true" />{p.titre}<span>{faites ? `${faites} sur ${f.length}` : `${f.length} étapes`}</span></a>;
      })}</nav>}
    </section>
    <div className="accueil">
      <nav className="menu" aria-label="Rayons">
        <ul>
          <li><a href={`#/${versRecherche({})}`}><Library aria-hidden="true" />Tout<span>{visibles.length}</span></a></li>
          {rayons.map(({ cat, fiches }) => <li key={cat}><a href={`#/${versRecherche({ categorie: cat })}`}><Icone de={cat} />{infosCategorie(cat, c).nom}<span>{fiches.length}</span></a></li>)}
        </ul>
        {incompletes > 0 && <ul><li><a href={`#/${versRecherche({ filtre: 'a-completer' })}`}><CircleDashed aria-hidden="true" />À compléter<span>{incompletes}</span></a></li></ul>}
      </nav>
      <div className="rayons">
        {rayons.map(({ cat, fiches }) => (
          <section key={cat}>
            <header><Icone de={cat} /><h2>{infosCategorie(cat, c).nom}</h2><p>{infosCategorie(cat, c).phrase}</p>{fiches.length > PAR_RAYON && <a href={`#/${versRecherche({ categorie: cat })}`}>Voir les {fiches.length}</a>}</header>
            <ul className="cartes">{fiches.slice(0, PAR_RAYON).map((e) => <Carte key={e.id} e={e} />)}</ul>
          </section>
        ))}
        {aRemplir.length > 0 && <section>
          <header><h2>Rayons à remplir</h2><p>Ou n'importe quel autre : en ajoutant une fiche, on peut créer son rayon.</p></header>
          <ul className="a-remplir">{aRemplir.map((cat) => <li key={cat}><a href={`#/nouveau?categorie=${cat}`}><Icone de={cat} /><strong>{infosCategorie(cat, c).nom}</strong><span>{infosCategorie(cat, c).phrase}</span></a></li>)}</ul>
        </section>}
      </div>
    </div>
    </main>
  );
}
