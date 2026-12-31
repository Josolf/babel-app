import { t } from './textes.ts';
import type { Categorie } from './types.ts';

const invite = (s: string) => `<!-- ${s} -->`;

/** Le guide de départ selon la catégorie. Les commentaires disparaissent à l'affichage. */
export function modeleGuide(categorie: Categorie): string {
  const sections: Record<string, [string, string][]> = {
    'logiciels': [[t.modeles.quoiCaSert, t.modeles.queCaFaitQuandServir], [t.modeles.installation, t.modeles.quIlFautCocherOu], [t.modeles.utilisation, t.modeles.gestesUtilesAvecCapturePar], [t.modeles.mesReglages, t.modeles.quiChangeParRapportAux], [t.modeles.depannage, t.modeles.problemeSaSolution]],
    'mes-outils': [[t.modeles.quoiCaSert, t.modeles.leProblemeRegle], [t.modeles.installation, t.modeles.depuisPcVierge], [t.modeles.utilisation, t.modeles.gestesUtilesAvecCapturePar], [t.modeles.modifierOutil, t.modeles.ouCodeCommentCompiler], [t.modeles.depannage, t.modeles.problemeSaSolution]],
    'modeles-3d': [[t.modeles.quoiCaSert, t.modeles.pieceQuElleTientOu], [t.modeles.impression, t.modeles.matiereHauteurCoucheParoisRemplissage], [t.modeles.montage, t.modeles.visserieOrdrePieces], [t.modeles.modifierLaPiece, t.modeles.fichierSourceCotesChanger]],
    'configurations': [[t.modeles.quoiCaSert, t.modeles.logicielOuAppareilRegle], [t.modeles.restaurer, t.modeles.ouCopierFichiersDansQuel], [t.modeles.sauvegarderANouveau, t.modeles.commentRefaireExport]],
    'scripts': [[t.modeles.quoiCaSert, t.modeles.queFaitScript], [t.modeles.lancer, t.modeles.commandeExacteDroitsNecessaires], [t.modeles.options, t.modeles.lesParametres], [t.modeles.annuler, t.modeles.commentRevenirArriere]],
    'procedures': [[t.modeles.quandLaSuivre, t.modeles.situationDepart], [t.modeles.avantDeCommencer, t.modeles.quIlFautAvoirSous], [t.modeles.etapes, t.modeles.actionParEtapeAvecCapture], [t.modeles.verifier, t.modeles.commentSavoirQueCaMarche], [t.modeles.revenirEnArriere, t.modeles.commentAnnuler]],
    'tutoriels': [[t.modeles.quOnApprend, t.modeles.resultatNiveauDepart], [t.modeles.ilFaut, t.modeles.materielLogicielsTemps], [t.modeles.leTuto, t.modeles.etapesOuLienEssentielRetenir], [t.modeles.pourAllerPlusLoin, t.modeles.autresLiensErreursEviter]],
    'sites': [[t.modeles.quoiCaSert, t.modeles.quOnYTrouveQuand], [t.modeles.bonASavoir, t.modeles.compteNecessaireLimitesReglagesUtiles]],
    'listes': [[t.modeles.laListe, t.modeles.elementParLigneAvecTiret]],
    'notes': [[t.modeles.essentiel, t.modeles.ideeOuInformationCommeJe], [t.modeles.ouCaVient, t.modeles.sourceSiElleCompte]],
    'ressources': [[t.modeles.ceQueEst, t.modeles.contenuSesVariantes], [t.modeles.ouEnServir, t.modeles.projetsOuLogicielsConcernes], [t.modeles.droits, t.modeles.quiFaitQuIlPermis]],
  };
  const libre: [string, string][] = [[t.modeles.quoiCaSert, t.modeles.queQuandServir], [t.modeles.bonASavoir, t.modeles.quIlFautRetenir]];
  return (sections[categorie] ?? libre).map(([t, i]) => `## ${t}\n\n${invite(i)}`).join('\n\n') + '\n';
}
