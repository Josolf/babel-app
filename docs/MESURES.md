# Mesures

## Ce que l'app consomme

Relevé sur le même PC, avec la même bibliothèque de 49 fiches. Une version qui dépasse un budget n'est pas publiée.

| | 0.4.0 | 0.5.0 | 0.6.0 | Budget |
|---|---|---|---|---|
| Processeur, fenêtre visible, sans rien faire | 0,15 % d'un cœur | 0,12 % | 0,18 % | 0,2 % |
| Processeur, fenêtre réduite | 0,27 % | 0,04 % | 0 % | 0,05 % |
| Mémoire | 103 Mo | 101 Mo | 98 Mo | 260 Mo |
| Démarrage avec cache | 0,48 s | 0,49 s | 0,49 s | 1 s |
| Réseau au démarrage | 6 Ko | 17 Ko, avec la recherche de mise à jour | 6 Ko | 400 Ko |
| Réseau au repos, en 80 secondes | 29 Ko | 0,1 Ko | 0,1 Ko, en 240 secondes | 0,5 Ko |
| Recherche dans 10 000 fiches | 66 ms | 66 ms | 12 ms | 100 ms |
| Sites contactés | GitHub et deux de Microsoft | GitHub | GitHub | Les lieux choisis |

Le moteur web de Windows cherchait ses propres modules chez Microsoft, une minute après l'ouverture. C'est coupé : Babel n'affiche aucun site, et ce moteur reçoit ses correctifs par Windows. Relevés complets dans [mesures](mesures/).

Depuis la 0.6.0, le processeur est mesuré sur deux minutes au lieu de 40 secondes : un court nettoyage de mémoire suffisait à fausser le relevé.

## Une archive chiffrée de 10 000 fiches

Fiches inventées, de la longueur de vraies fiches, sur un vrai dépôt GitHub. Version 0.6.0.

| | Mesure | Budget |
|---|---|---|
| Données à recevoir pour connaître toute la bibliothèque | 379 Ko | 400 Ko |
| Réseau de la première ouverture, tout compris | 495 Ko | 500 Ko |
| Première ouverture avec les huit mots, inscription de l'appareil comprise | 3,9 s | 5 s |
| Ouvertures suivantes | 0,5 s, 7 Ko | 1 s |
| Recherche, jusqu'à l'affichage | 82 ms | 250 ms |
| Mémoire | 126 Mo | 260 Mo |
| Processeur, sans rien faire | 0,09 % d'un cœur | 0,2 % |
| Place totale | 12,5 Mo, sans image | |

La première ouverture dépasse 400 Ko si l'on compte aussi l'habillage du réseau, l'inscription de l'appareil, cent modifications en attente et la recherche de mise à jour. Son budget est donc à part.

**Sur le Galaxy S21**, avec les 18 fiches de la bibliothèque d'essai : réouverture en 0,7 s avec une seule demande de 348 octets, 123 Mo de mémoire, photo compressée en 3,4 s et publiée en 3,4 s, fichier de 6 Mo publié en 6 s.

**Images** : une photo de 1 920 pixels fait 14 à 51 Ko en AVIF, contre 43 à 108 en WebP. **Modèles 3D** : vingt modèles variés, jusqu'aux valeurs impossibles, reviennent identiques au bit près.

## Objectifs de départ

Relevés le 29 décembre 2026 avec la version 0.1.0, sur la vraie app et le vrai dépôt.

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
| L'archive chiffrée, avec le vrai GitHub et deux appareils Windows | `node tests/vraie-chiffree.mjs src-tauri/target/release/babel.exe captures` dans `app`, après `cargo build --release` dans `cli`. L'essai crée puis vide `babel-test-archive`, un dépôt privé, à partir de `babel-test` |
| La même archive sur un téléphone | `node tests/telephone-chiffre.mjs <numéro de série> src-tauri/target/release/babel.exe captures` dans `app`, après `gradlew assembleEssai` |
| Une version 0.5 devant une archive chiffrée | `node tests/ancienne.mjs <babel.exe 0.5> captures` dans `app` |
| Ce que l'app consomme, comparé aux budgets | `node tests/mesures.mjs src-tauri/target/release/babel.exe` dans `app`. Cinq minutes, sans toucher au PC |
| La même chose avec 10 000 fiches chiffrées | `cargo run --release --example mesure 10000 <dossier>` dans `moteur`, puis la commande d'avant avec `BABEL_ARCHIVE` et `BABEL_PHRASE` |
| La mise à jour Windows, de 0.5.0 à 0.5.1 | `node tests/maj-windows.mjs captures` dans `app`. Une app d'essai s'installe à côté de la vraie, puis se désinstalle |
| La mise à jour Android | `node tests/maj-android.mjs <numéro de série> captures` dans `app`, téléphone allumé et déverrouillé |
| L'app Android, sur un téléphone relié par adb | `gradlew assembleEssai` dans `app/android`, puis `node tests/telephone.mjs <numéro de série> captures` dans `app`. Une version d'essai s'installe à côté de la vraie, lit et modifie un faux GitHub servi par le PC, puis se désinstalle |

Relevé Android du 31 décembre 2026 (Galaxy S21, versions d'essai de la 0.5.0 puis de la 0.6.0) : les 28 points passent, et la mise à jour de 0.5.0 à 0.5.1 aussi. Les 28 points comprennent créer, modifier et supprimer une fiche, une photo et un fichier de 6 Mo pris avec les sélecteurs d'Android, le brouillon retrouvé, le conflit avec une modification venue d'ailleurs, le refus d'un jeton en lecture seule, l'actualisation au retour dans l'app, la connexion, les images, la 3D au doigt, les téléchargements avec contrôle d'empreinte, le mode hors ligne et le bouton retour. Réouverture en 1 seconde environ. Reste à essayer avec un vrai jeton.
