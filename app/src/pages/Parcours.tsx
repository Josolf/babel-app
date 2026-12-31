import { t } from '../../../noyau/textes.ts';
import { infosCategorie } from '../../../noyau/categories.ts';
import { vueDeParcours } from '../../../noyau/parcours.ts';
import { salleDe } from '../../../noyau/salles.ts';
import type { Parcours as Suite } from '../../../noyau/types.ts';
import { useBabel } from '../contexte.tsx';
import { Entree, Vignette } from '../pieces/Decor.tsx';
import { Etapes, useCoches } from '../pieces/Etapes.tsx';
import { Icone } from '../pieces/Icone.tsx';
import { Avancee, useInstalles } from '../pieces/Installer.tsx';
import { versRecherche } from '../route.ts';
import { Fiche } from './Fiche.tsx';

/** Dans une bibliothèque en clair, un parcours a sa page. Dans l'archive chiffrée, c'est une fiche comme une autre. */
export function Parcours({ id }: { id: string }) {
  const { etat, coffre } = useBabel(), p = etat!.catalogue.parcours.find((x) => x.id === id);
  if (coffre) return <Fiche id={id} />;
  if (!p) return <main className="vide"><Vignette salle="procedures" /><h1>{t.parcours.parcoursIntrouvable}</h1><a className="bouton" href="#/">{t.parcours.retourAAccueil}</a></main>;
  return <Page p={p} />;
}

function Page({ p }: { p: Suite }) {
  const [coche, cocher] = useCoches(p.id), i = useInstalles(p.etapes), toutes = p.etapes.flatMap((e) => e.fiches);
  return (
    <main className="parcours">
      <Entree salle={salleDe(vueDeParcours(p))}>
        <p className="rayon"><a href={`#/${versRecherche({ categorie: 'procedures' })}`}><Icone de="procedures" />{infosCategorie('procedures').nom}</a></p>
        <h1>{p.titre}</h1>
        <p>{p.resume}</p>
        {!!p.etiquettes?.length && <p className="etiquettes">{p.etiquettes.map((t) => <a key={t} href={`#/${versRecherche({ etiquette: t })}`}>{t}</a>)}</p>}
        <Avancee faites={toutes.filter((f) => coche(f) || i.present(f)).length} total={toutes.length} i={i} />
      </Entree>
      <Etapes etapes={p.etapes} coche={coche} cocher={cocher} present={i.present} />
    </main>
  );
}
