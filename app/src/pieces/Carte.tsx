import { t } from '../../../noyau/textes.ts';
import type { Entree, Vue } from '../../../noyau/types.ts';
import { cleDeVue } from '../../../noyau/parcours.ts';
import { infosCategorie } from '../../../noyau/categories.ts';
import { useBabel, useImages } from '../contexte.tsx';
import { salleDe } from '../../../noyau/salles.ts';
import { Icone } from './Icone.tsx';
import { DECORS } from './Decor.tsx';

/** La couverture choisie, sinon la salle qui correspond au sujet : une capture ordinaire fait une mauvaise vignette. */
export function Couverture({ e }: { e: Entree }) {
  const image = useImages();
  const choisie = e.images.find((i) => i.nom.startsWith('00-')), url = choisie ? image(e, choisie.nom) : null;
  return <img className="couverture" src={url ?? DECORS[salleDe(e)]} alt="" loading="lazy" />;
}

const ORIGINE = { github: 'GitHub', winget: t.carte.installable, lien: t.carte.siteWeb, fichiers: t.carte.fichiers, aucune: t.carte.aLire } as const;

export function Carte({ e, categorie = false }: { e: Vue; categorie?: boolean }) {
  const { etat } = useBabel();
  return (
    <li>
      <a className="carte" href={`#/${cleDeVue(e)}`}>
        <Couverture e={e} />
        <strong>{e.titre}</strong>
        <span className="carte-resume">{e.resume}</span>
        <span className="carte-pied">
          {categorie && <span><Icone de={e.categorie} />{infosCategorie(e.categorie, etat!.catalogue).nom}</span>}
          <span>{ORIGINE[e.source.type]}</span>
          {e.etat === 'en-pause' && <em>{t.carte.enPause}</em>}{e.etat === 'archive' && <em>{t.carte.archivee}</em>}{e.manques.length > 0 && <em>{t.carte.aCompleter}</em>}
        </span>
      </a>
    </li>
  );
}
