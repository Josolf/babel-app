// Les quinze styles de tours et leurs chromas. Le premier chroma est celui du dessin ; les autres échangent des gammes de couleurs.
import { G } from './toile.mjs';
const { or, cuivre, argent, fer, verre, roche, bois, feuille, herbe, rouge, bleu, creme, sable, beton, neonA, neonB, patine, violet, rose, automne, neige, ombre } = G, ACAJOU = [...'0qrstuo'];
export const STYLES_DE_TOUR = {
  spirale: ['La Spirale', { azur: ['Azur', []], rubis: ['Rubis', [[verre, rouge]]], jade: ['Jade', [[verre, patine], [or, argent]]], obsidienne: ['Obsidienne', [[verre, ombre], [or, cuivre]]] }],
  orgue: ['Le Grand Orgue', { argent: ['Argent', []], cuivre: ['Cuivre', [[argent, cuivre], [ACAJOU, fer]]], ebene: ['Ébène', [[argent, or], [ACAJOU, ombre]]], ivoire: ['Ivoire', [[ACAJOU, creme], [argent, bleu]]] }],
  phare: ['Le Phare', { laiton: ['Laiton', []], signal: ['Signal', [[or, rouge]]], craie: ['Craie', [[or, neige]]], patine: ['Vert-de-gris', [[or, patine]]] }],
  carillon: ['Le Carillon', { cuivre: ['Cuivre', []], givre: ['Givre', [[or, argent], [cuivre, bleu]]], patine: ['Vert-de-gris', [[cuivre, patine]]], bonbon: ['Bonbon', [[or, creme], [cuivre, rose]]] }],
  harpe: ['La Harpe', { azur: ['Azur', []], perle: ['Perle', [[verre, neige]]], pourpre: ['Pourpre', [[verre, violet]]], obsidienne: ['Obsidienne', [[verre, ombre], [or, cuivre]]] }],
  pile: ['La Pile', { contes: ['Contes', []], cuirs: ['Vieux cuirs', [[rouge, bois], [bleu, ombre], [feuille, cuivre]]], pastel: ['Pastel', [[rouge, rose], [bleu, violet], [feuille, patine], [cuivre, bleu]]], minuit: ['Minuit', [[rouge, violet], [bleu, fer], [feuille, bleu], [cuivre, ombre], [or, argent]]] }],
  arbre: ['Le Grand Arbre', { ete: ['Été', []], automne: ['Automne', [[feuille, automne], [herbe, sable]]], cerisier: ['Cerisier', [[feuille, rose]]], hiver: ['Hiver', [[feuille, neige], [herbe, neige], [bois, ombre]]] }],
  tortue: ['La Tortue', { jungle: ['Jungle', []], lagon: ['Lagon', [[feuille, patine], [cuivre, bleu]]], corail: ['Corail', [[feuille, violet], [cuivre, rose], [rouge, violet]]], ancienne: ['Ancienne', [[cuivre, roche], [rouge, ombre]]] }],
  ile: ["L'Île volante", { prairie: ['Prairie', []], automne: ['Automne', [[feuille, automne], [herbe, sable], [bleu, rouge]]], neige: ['Neige', [[feuille, neige], [herbe, neige]]], reve: ['Rêve', [[feuille, rose], [herbe, violet], [roche, violet], [bleu, rose]]] }],
  fusee: ['La Fusée', { rouge: ['Rouge', []], cobalt: ['Cobalt', [[rouge, bleu]]], menthe: ['Menthe', [[rouge, patine]]], nocturne: ['Nocturne', [[creme, ombre], [rouge, or]]] }],
  neon: ['Le Néon', { cyber: ['Cyber', []], ambre: ['Ambre', [[neonA, automne], [neonB, or]]], toxique: ['Toxique', [[neonA, feuille], [neonB, violet]]], glace: ['Glace', [[neonA, neige], [neonB, bleu]]] }],
  pagode: ['La Pagode', { saphir: ['Saphir', []], jade: ['Jade', [[bleu, patine]]], laque: ['Laque noire', [[bleu, ombre], [rouge, bois]]], sakura: ['Sakura', [[bleu, rose], [rouge, violet]]] }],
  champignons: ['Le Champignon', { amanite: ['Amanite', []], cepes: ['Cèpes', [[rouge, bois], [bleu, cuivre], [or, sable]]], feerie: ['Féerie', [[rouge, violet], [bleu, rose], [or, patine]]], givre: ['Givre', [[rouge, bleu], [bleu, neige], [or, violet], [herbe, neige]]] }],
  sablier: ['Le Sablier', { desert: ['Désert', []], mars: ['Mars', [[sable, rouge], [or, cuivre]]], lune: ['Lune', [[sable, roche], [or, argent]]], songe: ['Songe', [[sable, violet], [or, rose]]] }],
  pierre: ['Le Château', { basalte: ['Basalte'], ivoire: ['Ivoire'], ardoise: ['Ardoise'], cerisier: ['Cerisier'], braise: ['Braise'] }],
};
/** Les chromas du Château ont chacun leur dessin : leur couronne change aussi. */
export const DESSIN_A_PART = 'pierre';
