import { langue, t } from '../../../noyau/textes.ts';
import { useMemo } from 'react';
import { chercher, preparer } from '../../../noyau/recherche.ts';
import { infosCategorie, listeCategories } from '../../../noyau/categories.ts';
import { cleDeVue, vues } from '../../../noyau/parcours.ts';
import { salleDeCategorie } from '../../../noyau/salles.ts';
import { useBabel } from '../contexte.tsx';
import { Entree } from '../pieces/Decor.tsx';
import { Carte } from '../pieces/Carte.tsx';
import { aller, versRecherche, type Route } from '../route.ts';

export function Resultats({ route }: { route: Route }) {
  const { etat } = useBabel();
  const catalogue = etat!.catalogue, { categories } = catalogue, entrees = useMemo(() => vues(catalogue), [catalogue]);
  const index = useMemo(() => preparer(entrees, categories), [entrees, categories]);
  const q = route.q.get('q') ?? '', categorie = route.q.get('categorie') ?? '', etiquette = route.q.get('etiquette') ?? '', filtre = route.q.get('filtre') ?? '';
  const trouves = useMemo(() => chercher(index, q).filter((e) => (!categorie || e.categorie === categorie) && (!etiquette || e.etiquettes.includes(etiquette))
    && (filtre === 'archive' ? e.etat === 'archive' : e.etat !== 'archive' || !!q) && (filtre !== 'a-completer' || e.manques.length > 0)), [index, q, categorie, etiquette, filtre]);
  const changer = (plus: Record<string, string>) => {
    const p = Object.fromEntries(Object.entries({ q, categorie, etiquette, filtre, ...plus }).filter(([, v]) => v));
    aller(versRecherche(p), true);
  };
  const etiquettes = useMemo(() => {
    const n = new Map<string, number>();
    for (const e of entrees) if (e.etat !== 'archive' && (!categorie || e.categorie === categorie)) for (const t of e.etiquettes) n.set(t, (n.get(t) ?? 0) + 1);
    return [...n].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], langue)).slice(0, 24);
  }, [entrees, categorie]);
  const titre = q ? t.resultats.entreGuillemets(q) : filtre === 'a-completer' ? t.resultats.fichesACompleter : filtre === 'archive' ? t.resultats.fichesArchivees : etiquette ? t.resultats.etiquette(etiquette) : categorie ? infosCategorie(categorie, catalogue).nom : t.resultats.toutesLesFiches;
  return (
    <main className="resultats">
      <Entree salle={!trouves.length ? 'espace' : !q && categorie ? salleDeCategorie(categorie) : filtre === 'a-completer' ? 'dessin' : 'archives'}>
        <h1>{titre}</h1>
        <p>{t.resultats.fiches(trouves.length, !q && !etiquette && !filtre && categorie ? infosCategorie(categorie, catalogue).phrase : '')}</p>
      </Entree>
      <div className="filtres">
        <label>{t.resultats.categorie}{' '}<select value={categorie} onChange={(e) => changer({ categorie: e.target.value })}><option value="">{t.resultats.toutes}</option>{listeCategories(catalogue).map((c) => <option key={c} value={c}>{infosCategorie(c, catalogue).nom}</option>)}</select></label>
        <label>{t.resultats.etat}{' '}<select value={filtre} onChange={(e) => changer({ filtre: e.target.value })}><option value="">{t.resultats.enService}</option><option value="a-completer">{t.resultats.aCompleter}</option><option value="archive">{t.resultats.archivees}</option></select></label>
        <div className="etiquettes">{etiquettes.map(([t]) => <button type="button" key={t} aria-pressed={t === etiquette} onClick={() => changer({ etiquette: t === etiquette ? '' : t })}>{t}</button>)}</div>
      </div>
      {trouves.length ? <ul className="cartes">{trouves.map((e) => <Carte key={cleDeVue(e)} e={e} categorie={!categorie} />)}</ul>
        : <div className="vide"><p>{t.resultats.aucuneFicheNeCorrespond}</p>{(categorie || etiquette || filtre) && <button type="button" className="bouton" onClick={() => changer({ categorie: '', etiquette: '', filtre: '' })}>{t.resultats.retirerLesFiltres}</button>} <a className="bouton" href={`#/nouveau?titre=${encodeURIComponent(q)}`}>{t.resultats.ajouterUneFiche}</a></div>}
    </main>
  );
}
