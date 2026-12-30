# Mesures

Relevées le 29 décembre 2026 avec la version 0.1.0, sur la vraie app et le vrai dépôt.

| N° | Objectif | Mesure | État |
|---|---|---|---|
| O1 | Trouver une fiche en moins de 10 secondes | Recherche en 20 ms, accents et fautes acceptés. Pas chronométré avec une personne | À confirmer à l'usage |
| O2 | Ajouter un outil depuis son adresse GitHub en moins de 2 minutes | L'adresse remplit la fiche, il reste à publier. Pas chronométré | À confirmer à l'usage |
| O3 | App sous 30 Mo, cache sous 300 Mo | Installateur 3,3 Mo, programme 6 Mo, APK 1,9 Mo. Plafond du cache testé | Tenu |
| O4 | Accueil en moins de 2 s, recherche en moins de 100 ms sur 500 fiches | 0,6 s avec cache, 1,3 à 1,9 s sans, recherche en 20 ms | Tenu |
| O5 | Dépôt sous 1 Go | Moins de 10 Mo | Tenu |
| O6 | Remonter un PC avec le parcours « PC neuf » | Pas encore joué sur un Windows vierge | À faire |
| O7 | Fiche lisible sans compte GitHub | PDF et ZIP vérifiés. Pas encore envoyés à quelqu'un | À confirmer |
| O8 | Aucun secret dans l'historique | Tout l'historique relu par le détecteur, rien trouvé | Tenu |
| O9 | Archive utilisable sans l'app | Fiches, index et fichiers lisibles sur github.com. Remplacé au lot 2 par l'export en clair | Tenu |

## Refaire les essais

| Quoi | Commande |
|---|---|
| Les images des tours et des salles | `node decor/dessiner.mjs` dans `app`. Un style s'ajoute dans `decor/tours-hautes.mjs`, ses chromas dans `decor/chromas.mjs` |
| Fiches, sécurité, écriture | `npm test` |
| Interface, dont le format téléphone | `npm test` dans `app` |
| La vraie app Windows, avec le vrai GitHub | `node tests/vraie-app.mjs src-tauri/target/release/babel.exe captures` dans `app`. L'essai lit la bibliothèque du compte connecté, `babel`, et n'écrit que dans `babel-test` |
| L'app Android, sur un téléphone relié par adb | `gradlew assembleEssai` dans `app/android`, puis `node tests/telephone.mjs <numéro de série> captures` dans `app`. Une version d'essai s'installe à côté de la vraie, lit et modifie un faux GitHub servi par le PC, puis se désinstalle |

Relevé Android du 30 décembre 2026 (Galaxy S21, Android 15, version d'essai) : les 27 points passent, dont créer, modifier et supprimer une fiche, une photo et un fichier de 6 Mo pris avec les sélecteurs d'Android, le brouillon retrouvé, le conflit avec une modification venue d'ailleurs, le refus d'un jeton en lecture seule, l'actualisation au retour dans l'app, la connexion, les images, la 3D au doigt, les téléchargements avec contrôle d'empreinte, le mode hors ligne et le bouton retour. Réouverture en 1 seconde environ. Reste à essayer avec un vrai jeton.
