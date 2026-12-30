import type { Categorie } from './types.ts';

const invite = (s: string) => `<!-- ${s} -->`;

/** Le guide de départ selon la catégorie. Les commentaires disparaissent à l'affichage. */
export function modeleGuide(categorie: Categorie): string {
  const sections: Record<string, [string, string][]> = {
    'logiciels': [['À quoi ça sert', 'Ce que ça fait, et quand s’en servir.'], ['Installation', 'Ce qu’il faut cocher ou refuser pendant l’installation.'], ['Utilisation', 'Les gestes utiles, avec une capture par étape.'], ['Mes réglages', 'Ce qui change par rapport aux réglages d’origine.'], ['Dépannage', 'Un problème, sa solution.']],
    'mes-outils': [['À quoi ça sert', 'Le problème réglé.'], ['Installation', 'Depuis un PC vierge.'], ['Utilisation', 'Les gestes utiles, avec une capture par étape.'], ['Modifier l’outil', 'Où est le code, comment le compiler.'], ['Dépannage', 'Un problème, sa solution.']],
    'modeles-3d': [['À quoi ça sert', 'La pièce et ce qu’elle tient ou répare.'], ['Impression', 'Matière, hauteur de couche, parois, remplissage, orientation, supports.'], ['Montage', 'Visserie, ordre des pièces.'], ['Modifier la pièce', 'Le fichier source et les cotes à changer.']],
    'configurations': [['À quoi ça sert', 'Le logiciel ou l’appareil réglé.'], ['Restaurer', 'Où copier les fichiers, dans quel ordre.'], ['Sauvegarder à nouveau', 'Comment refaire l’export.']],
    'scripts': [['À quoi ça sert', 'Ce que fait le script.'], ['Lancer', 'La commande exacte, et les droits nécessaires.'], ['Options', 'Les paramètres.'], ['Annuler', 'Comment revenir en arrière.']],
    'procedures': [['Quand la suivre', 'La situation de départ.'], ['Avant de commencer', 'Ce qu’il faut avoir sous la main.'], ['Étapes', 'Une action par étape, avec une capture.'], ['Vérifier', 'Comment savoir que ça a marché.'], ['Revenir en arrière', 'Comment annuler.']],
    'tutoriels': [['Ce qu’on apprend', 'Le résultat, et le niveau de départ.'], ['Il faut', 'Le matériel, les logiciels, le temps.'], ['Le tuto', 'Les étapes, ou le lien et l’essentiel à en retenir s’il vient d’ailleurs.'], ['Pour aller plus loin', 'Autres liens, erreurs à éviter.']],
    'sites': [['À quoi ça sert', 'Ce qu’on y trouve, et quand y aller.'], ['Bon à savoir', 'Compte nécessaire, limites, réglages utiles, solutions de rechange.']],
    'listes': [['La liste', 'Un élément par ligne, avec un tiret. Un tableau marche aussi.']],
    'notes': [['L’essentiel', 'L’idée ou l’information, comme je voudrais la relire dans six mois.'], ['D’où ça vient', 'La source, si elle compte.']],
    'ressources': [['Ce que c’est', 'Le contenu et ses variantes.'], ['Où s’en servir', 'Les projets ou les logiciels concernés.'], ['Droits', 'Qui l’a fait, et ce qu’il est permis d’en faire.']],
  };
  const libre: [string, string][] = [['À quoi ça sert', 'Ce que c’est, et quand s’en servir.'], ['Bon à savoir', 'Ce qu’il faut retenir.']];
  return (sections[categorie] ?? libre).map(([t, i]) => `## ${t}\n\n${invite(i)}`).join('\n\n') + '\n';
}
