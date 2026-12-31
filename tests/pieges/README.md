# Contenus piégés

Ce qu'une personne mal intentionnée pourrait glisser dans un README, une fiche ou un fichier joint. Rejoués à chaque version : rien ne doit s'exécuter, rien ne doit être demandé à un autre site, et la page doit rester utilisable.

- `page.md` : pages et README. Joué dans l'interface par `app/tests/pieges.spec.ts`.
- `image.svg` : une image qui contient du code.
- `document.pdf.txt` : un PDF qui lance une action et nomme son auteur.
- `adresses.txt` : adresses d'images, `babel://` sous Windows et `/blob/` sur Android. Jouées par `cargo test` et `app/tests/telephone.mjs`.

Archives piégées : fabriquées par `tests/scanner.test.ts`, car une archive qui gonfle à 80 Mo n'a rien à faire dans un dépôt.
