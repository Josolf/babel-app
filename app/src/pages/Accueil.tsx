import { t } from '../../../noyau/textes.ts';
import { CircleDashed, Library } from 'lucide-react';
import { useMemo } from 'react';
import { estDans, infosCategorie, listeCategories } from '../../../noyau/categories.ts';
import { cleDeVue, vues } from '../../../noyau/parcours.ts';
import { useBabel } from '../contexte.tsx';
import { Carte } from '../pieces/Carte.tsx';
import { ancienDepot } from '../coeur/conversion.ts';
import { Icone } from '../pieces/Icone.tsx';
import { compter, MenuRayons } from '../pieces/Rayons.tsx';
import { MaTour, useImageTour, useTour } from '../pieces/Tour.tsx';
import { versRecherche } from '../route.ts';

const PAR_RAYON = 12;

export function Accueil() {
  const { etat, coffre } = useBabel();
  const c = etat!.catalogue;
  const visibles = useMemo(() => vues(c).filter((e) => e.etat !== 'archive'), [c]);
  const { style, chroma, moment } = useTour(), tour = useImageTour(style, chroma, moment);
  const incompletes = visibles.filter((e) => e.manques.length).length;
  const nombres = useMemo(() => compter(visibles), [visibles]), principaux = useMemo(() => listeCategories(c).filter((x) => !x.includes('/')), [c]);
  const rayons = principaux.map((cat) => ({ cat, fiches: visibles.filter((e) => estDans(e.categorie, cat)) })).filter((r) => r.fiches.length);
  const aRemplir = principaux.filter((cat) => !rayons.some((r) => r.cat === cat)), ancien = coffre && ancienDepot.lire();

  if (!visibles.length) return (
    <main className="vide">
      <MaTour className="illustre" />
      <h1>{t.accueil.bibliothequeVide}</h1>
      <p>{t.accueil.procedureLogicielModele3dListe}</p>
      {ancien && <a className="bouton fort" href="#/conversion">{t.conversion.reprendre(ancien)}</a>}
      <a className={`bouton${ancien ? '' : ' fort'}`} href="#/nouveau">{t.accueil.ajouterPremiereFiche}</a>
    </main>
  );
  return (
    <main>
    <section className="accueil-tete" style={{ backgroundImage: tour && `url(${tour})` }}>
      <h1>{t.accueil.maBibliotheque}</h1>
      <p>{t.accueil.fichesPourGarderRetrouverTout(visibles.length)}</p>
    </section>
    <div className="accueil">
      <nav className="menu" aria-label={t.accueil.rayons}>
        <ul>
          <li><a href={`#/${versRecherche({})}`}><Library aria-hidden="true" />{t.accueil.tout}<span>{visibles.length}</span></a></li>
          <MenuRayons catalogue={c} nombres={nombres} />
        </ul>
        {incompletes > 0 && <ul><li><a href={`#/${versRecherche({ filtre: 'a-completer' })}`}><CircleDashed aria-hidden="true" />{t.accueil.aCompleter}<span>{incompletes}</span></a></li></ul>}
      </nav>
      <div className="rayons">
        {rayons.map(({ cat, fiches }) => (
          <section key={cat}>
            <header><Icone de={cat} /><h2>{infosCategorie(cat, c).nom}</h2><p>{infosCategorie(cat, c).phrase}</p>{fiches.length > PAR_RAYON && <a href={`#/${versRecherche({ categorie: cat })}`}>{t.accueil.voirLes(fiches.length)}</a>}</header>
            <ul className="cartes">{fiches.slice(0, PAR_RAYON).map((e) => <Carte key={cleDeVue(e)} e={e} />)}</ul>
          </section>
        ))}
        {aRemplir.length > 0 && <section>
          <header><h2>{t.accueil.rayonsARemplir}</h2><p>{t.accueil.ouImporteQuelAutreAjoutant}</p></header>
          <ul className="a-remplir">{aRemplir.map((cat) => <li key={cat}><a href={`#/nouveau?categorie=${cat}`}><Icone de={cat} /><strong>{infosCategorie(cat, c).nom}</strong><span>{infosCategorie(cat, c).phrase}</span></a></li>)}</ul>
        </section>}
      </div>
    </div>
    </main>
  );
}
