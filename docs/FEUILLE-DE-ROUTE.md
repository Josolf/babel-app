# Feuille de route

Écrite le 30 décembre 2026, après la version 0.4.0. Elle prévoit les 163 idées retenues, réunies en 121 chantiers, l'archive chiffrée et ses rangements, et les protections.

## Reprendre ici

1. Lire « L'archive », « Règles », « Sobriété », puis « Décisions ».
2. Prendre le premier lot qui a encore des cases vides, et le faire dans l'ordre.
3. Finir un lot : tests, mesures de sobriété, vraie app Windows, essai sur téléphone, version publiée avec ses défauts connus dans [Versions](VERSIONS.md), cases cochées ici.
4. Sans ligne « Prêt quand », une idée est prête quand chaque case marche sur PC et sur téléphone, avec un test, dans les budgets de sobriété.

Un numéro est celui de l'idée d'origine. `14+64` : deux idées proches, faites ensemble.

| Lot | Version | Contenu | Idées | En plus |
|---|---|---|---|---|
| 1 | 0.5 | Fondations et premières protections | 36, 201 | Séparer l'app et l'archive, mesures de sobriété, textes prêts à traduire, journal technique, P1 à P6 |
| 2 | 0.6 | Nouvelle archive chiffrée | 60, 31, 32 | A1 à A5, stockage compact |
| 3 | 0.7 | Ranger son archive où l'on veut | 38+40, 202 | L1 à L6 : GitHub, dossier, serveur, réseau local, Tailscale, téléphone. Migrer de l'un à l'autre. P7 |
| 4 | 0.8 | Copies, coffre et protections | 92, 33+183, 43, 90, 185, 187 | P8 à P10 |
| 5 | 0.9 | Ajouter plus vite | 2, 1, 3+163, 4+164, 5, 6, 58 |  |
| 6 | 0.10 | Écrire | 9+101, 102, 103, 26+108, 109, 41+107, 56+105, 104, 106 |  |
| 7 | 0.11 | Retrouver, organiser, confort | 113, 10+59+119, 11, 14+64, 114, 12+13, 61+115, 16, 65, 62, 116, 117+121, 118, 66, 19, 39, 35+63, 110+186, 42+198, 44 |  |
| 8 | 0.12 | Vie quotidienne | 81, 53, 21, 126, 127, 125, 22+129+130+160, 72, 132, 131, 134, 68+70, 69, 73, 71 |  |
| 9 | 0.13 | Savoir, créer, jouer | 20+138+139, 137, 23, 148+153, 149, 150+151+152, 154, 24+143, 142, 25+146, 147, 144, 145, 76, 67+123+162, 141 |  |
| 10 | 0.14 | Importer et relier | 34, 52, 55, 57, 78, 166, 54 | Bot Discord en projet à part |
| 11 | 0.15 | 3D et bobines | 27, 155+156+157+158, 159, 161, 30 | Bobines en projet à part |
| 12 | 0.16 | Partager, et les autres écrans | 84, 85, 87+176+177, 86+178, 91, 88+182, 89, 174, 173, 172 | 174 a sa propre partie sécurité |
| 13 | 1.0 | La tour vivante | 46, 47, 49, 197, 193, 18, 191, 93, 94+189+195, 95, 98+192, 196, 99 | 197 est dans la Grande Tour |
| 14 | 1.1 | Le bibliothécaire | 50, 100+200, 112 |  |
| 15 | 1.2 | Tout vérifier | 203, 204, 205 | Design et confort, puis essai complet, puis sécurité. Toujours en dernier |

L'ordre n'est pas celui des envies. La mise à jour depuis l'app passe en premier, car chaque lot demandera de mettre à jour le PC et le téléphone. L'archive et ses rangements viennent avant tout le reste : chaque fonction s'appuiera dessus, et convertir plus tard coûterait bien plus cher.

Les lots 1 à 4 se font en entier et dans l'ordre. Ensuite, l'ordre peut changer selon l'envie, et chaque idée peut sortir seule : mieux vaut une version utile toutes les quelques idées qu'un lot énorme attendu des mois.

## L'archive : chiffrée, et rangée où l'on veut

Décidé le 30 décembre 2026. Les fiches ne se lisent plus sur github.com : elles se lisent dans l'app. GitHub reste le rangement en ligne proposé par défaut, et n'y reçoit que des données chiffrées. On chiffre les **données**, pas l'app, dont le code ne contient rien de secret.

```text
 PC, téléphone, outil en ligne de commande      ← les seuls à avoir les clés
        │ chiffre et déchiffre sur l'appareil
        ├── GitHub                  en ligne, par défaut
        ├── Serveur Babel           chez soi, réseau local ou Tailscale
        └── Dossier                 PC, disque externe, téléphone
```

**Un lieu** est une archive complète : son catalogue, ses objets, ses clés. L'app réunit tous les lieux dans une seule bibliothèque. Exemple visé : les fiches courantes sur GitHub, les sensibles sur le serveur maison.

- Chaque fiche a **un seul lieu**. Deux lieux ne peuvent donc pas se contredire.
- Un lieu injoignable : ses fiches **n'apparaissent nulle part**, ni rayon, ni recherche, ni compteur, ni parcours, ni widget, ni Grande Tour. Réglages indique « Serveur injoignable », pour qu'on ne les croie pas perdues.
- Un lieu peut être marqué **sensible** : jamais proposé pour un partage, une IA, une télé ou un navigateur. Le **coffre** est un lieu sensible avec une deuxième serrure.
- Un lieu n'apprend rien des autres : ni titre, ni nombre, ni existence.

Ce que cela change, à accepter :

| On perd | Ce qui le remplace |
|---|---|
| Lire et modifier une fiche sur github.com | L'app, et un outil en ligne de commande |
| Ajouter une fiche en créant un dossier sur GitHub | `babel ajouter`, utilisable aussi par un assistant qui remplit la bibliothèque |
| Le contrôle des fiches par GitHub à chaque envoi | Les mêmes contrôles, faits par l'app avant l'envoi |
| Un mot de passe oublié sans conséquence | La phrase de secours. **Sans elle ni appareil, l'archive est perdue** |

| 10 000 fiches fictives, chiffrées | Mesuré |
|---|---|
| Une fiche | 860 octets en moyenne, sur les 49 vraies : 41 Ko en tout, contre 53 en clair |
| Archive entière, sans les images | 9,7 Mo |
| Catalogue reçu au premier démarrage | 368 Ko |
| 100 modifications, catalogue du rayon renvoyé à chaque fois | + 3,2 Mo |
| 100 modifications, avec un journal des changements | **+ 0,2 Mo**, 15 fois moins. C'est le choix retenu |

## Règles

- **Jamais enfermé.** L'archive est chiffrée, mais son format est public et décrit. N'importe quelle copie s'exporte en clair avec la phrase de secours, sans GitHub et sans l'app.
- **Optionnel.** Météo, IA, fiches récentes, notifications, compagnon et verrouillage se coupent un par un. L'app complète fonctionne sans aucun d'eux.
- **Chiffré partout.** Aucun rangement ne reçoit de texte en clair ni de clé. Seul un geste voulu sort du contenu lisible : export, envoi d'un fichier, IA en ligne. L'app le rappelle à ce moment-là.
- **Privé par défaut.** Rien n'est partagé, envoyé à une IA ou à un service sans un choix fait pour cela. Un partage est toujours une copie, jamais un accès à sa bibliothèque. Une bibliothèque commune (86) est un lieu à part.
- **Utilisable par quelqu'un d'autre.** Rien de propre à une personne dans le code : ni adresse, ni ville, ni serveur. Chaque réglage a un choix par défaut qui marche seul.
- **PC et téléphone ensemble.** Une fonction qui n'a pas de sens sur l'un des deux le dit ici.
- **Les dessins se montrent avant d'être intégrés.** Une tour doit être haute et élancée, en pixel art posé à la main.
- **Anciennes versions.** Quand le catalogue change de version, une app plus ancienne affiche « Mettre l'app à jour », comme elle sait déjà le faire, et n'écrit rien.

## Sobriété

Règle aussi importante que les fonctions : **l'app doit rester légère, rapide, et ne presque rien consommer.** Une fonction qui dépasse un budget est corrigée ou retirée, pas publiée « pour voir ».

| Mesure | Version 0.6.0 | Budget |
|---|---|---|
| Processeur, accueil ouvert sans rien faire | 0,18 % d'un cœur, sur 2 minutes | 0,2 % |
| Processeur, décor animé, fenêtre au premier plan | | 2 % d'un cœur |
| Processeur, fenêtre cachée | 0 % | 0,05 %, tout s'arrête |
| Mémoire, fenêtre ouverte | 98 Mo, 126 Mo avec 10 000 fiches, sans compter ce que Windows partage entre programmes | 260 Mo |
| Démarrage avec cache | 0,5 s | 1 s |
| Recherche | 16 ms sur 10 000 fiches, 82 ms jusqu'à l'affichage | 100 ms |
| Réseau au démarrage | 379 Ko de données la première fois pour 10 000 fiches, 7 Ko ensuite | Moins de 400 Ko pour 10 000 fiches, presque rien si rien n'a changé |
| Installateur, APK | 5,3 Mo, 5,9 Mo | 10 Mo, 8 Mo |
| Serveur Babel, au repos | | 0 % du processeur, 20 Mo de mémoire |
| Téléphone, app fermée | Rien ne tourne | Rien, sauf les rappels demandés |

- Pas de vérification en boucle : on attend un événement, ou l'heure exacte du prochain changement.
- Les longues listes n'affichent que ce qui est à l'écran. La recherche travaille hors de l'affichage, sur un index gardé d'une fois à l'autre.
- Une partie lourde (PDF, 3D, carte, schémas, éditeur de pixels, IA) ne se charge qu'à l'ouverture et se libère à la fermeture. Si elle ne tient pas dans le budget de l'installateur, elle se télécharge à la première utilisation, signée comme l'app.
- **Mode économe** : animations et sons coupés sur batterie faible, et à la demande. Fait avec l'idée 46.
- Ces mesures sont automatisées au lot 1, puis relevées dans [MESURES.md](MESURES.md) à chaque version.

## Décisions

| N° | Sujet | Décision |
|---|---|---|
| D1 | Bobines | **Validé** : projet à part, relié à Babel. Essayer Spoolman d'abord |
| D2 | Origine des mises à jour pour les autres personnes | **Validé** le 30 décembre 2026 : `babel-app` est public, sous licence MIT. Il ne contient aucune vraie fiche, et `babel` reste privé |
| D3 | Factures | **Validé** : hors de Babel jusqu'au coffre (lot 4) |
| D4 | Films | **Validé** : sans TMDB, avec Wikidata et Wikipédia |
| D5 | Espace de partage public, contenu chiffré, pour 85 et 87 | **À décider** avant le lot 12. Il montrerait à tous qu'un partage existe, avec ses dates et son volume, jamais son contenu |
| D6 | Application GitHub « Babel », pour 86 | **À créer par l'utilisateur** au lot 12 |
| D7 | Lecture sur github.com | **Validé** : abandonnée. GitHub reste un rangement en ligne, chiffré |
| D8 | Plusieurs lieux | **Validé** : un seul lieu par fiche, et rien d'affiché si le lieu est injoignable |
| D9 | Accès par navigateur (174) | **Validé** : coupé par défaut, sans accès au coffre, et publié seulement si ses essais d'attaque passent |

## Ce qui est protégé, et ce qui ne l'est pas

| | Aujourd'hui, 0.4 | Archive chiffrée, 0.6 | Lieu sensible, 0.7, ou coffre, 0.8 |
|---|---|---|---|
| Quelqu'un sur le réseau | Protégé | Protégé | Protégé |
| Un inconnu sur GitHub | Protégé, dépôt privé | Protégé | Rien n'y est, si le lieu est ailleurs |
| Compte GitHub piraté | **Tout est lisible** | Illisible | Illisible |
| GitHub lui-même | **Peut lire** dans des cas prévus par ses [conditions](https://docs.github.com/en/site-policy/github-terms/github-terms-of-service) : sécurité, assistance, loi | Illisible. Dates et volume visibles | Ne sait rien d'un lieu ailleurs |
| Serveur maison volé ou piraté | | | Illisible |
| Quelqu'un sur le PC, session ouverte | **Fiches et cache lisibles** | Fiches lisibles dans l'app, cache chiffré au lot 3 | Coffre fermé : illisible |
| Phrase et appareils tous perdus | Sans effet | **Perdu pour toujours** | **Perdu pour toujours** |

Tant que l'archive n'est pas chiffrée, rien de sensible n'entre dans Babel.

---

## Lot 1 : fondations et premières protections (0.5)

Fait le 31 décembre 2026.

### 36. Mise à jour depuis l'app
- [x] Un point discret sur Réglages quand une version existe, avec ses nouveautés et **Mettre à jour**. Jamais d'installation sans clic. La vérification se coupe.
- [x] Windows : module de mise à jour de Tauri. Il exige une signature. La clé de signature va dans `~/.babel`, jamais dans le dépôt. Il demande Rust 1.94.
- [x] Android : télécharger l'APK, vérifier son empreinte, ouvrir l'installateur du système. Android demande une autorisation la première fois.
- [x] Brouillons enregistrés avant l'arrêt de l'app.
- **Prêt quand** : 0.5.0 passe seule à 0.5.1 sur Windows et sur Android, connexion et réglages gardés, et un fichier abîmé ou mal signé est refusé.

### 201. Les parcours deviennent des fiches comme les autres
Demandé le 30 décembre 2026. « PC neuf » occupe un gros bouton en haut de l'accueil, alors que ce n'est qu'un usage parmi d'autres.

- [x] Retirer ces boutons de l'accueil, pour tous les parcours. Chacun devient une carte ordinaire, rangée dans Procédures, trouvée par la recherche et les étiquettes.
- [x] La page garde ses étapes à cocher, l'avancement et l'installation des logiciels manquants.
- [x] Au lot 2, dans le nouveau format : un parcours est une fiche qui a des étapes, avec texte, images, rayon et étiquettes au choix. A4 convertit ceux qui existent, cases cochées comprises.
- **Prêt quand** : rien sur l'accueil ne distingue « PC neuf » d'une autre fiche, et refaire un PC marche comme avant.

### Séparer l'app et l'archive
- [x] Le code, ses exemples, ses tests et ses captures ne dépendent plus d'aucune vraie fiche. Une petite bibliothèque inventée, [exemple](../exemple/README.md), les remplace.
- [x] Deux dépôts, depuis le 30 décembre 2026 : `babel-app` pour le code, la présentation et les téléchargements, avec un historique neuf ; `babel` pour les fiches, où l'app les cherche déjà. Le lot 2 les déplacera dans une archive chiffrée, par A4.
- [x] `babel-app` est public : la mise à jour (36) n'a besoin d'aucun accès particulier.

### Préparer la suite
- [x] Mesures de sobriété automatisées, avec la 0.4.0 comme référence.
- [x] La tour calcule l'heure de son prochain changement, au lieu de regarder l'heure toutes les 30 secondes.
- [x] Tous les textes de l'app dans un fichier par langue, pour l'idée 89. Un test refuse un texte écrit en dur ou manquant.
- [x] **Journal technique**, demandé avec l'idée 142 : pour dépanner l'app. Il reste sur l'appareil, 7 jours, taille limitée, et **ne contient ni texte, ni titre, ni clé, ni jeton**. Relu à l'écran avant tout envoi, jamais envoyé tout seul.

### Protections à faire tout de suite
Constaté le 30 décembre 2026 : dépôt privé, jeton rangé dans le coffre-fort du système, aucun module web vulnérable connu. Restent ces points.

- [x] **P1. Branche principale protégée** contre l'effacement et la réécriture de l'historique, sur les deux dépôts, par la règle GitHub « Historique protégé ». Personne n'en est dispensé. L'allègement de l'idée 31 devra la suspendre un instant, avec l'accord de l'utilisateur, puis la remettre.
- [x] **P2. Jeton au plus juste.** « Reprendre la session de ce PC » emprunte à GitHub CLI un accès plus large que Babel. Recommander un jeton limité, signaler des droits en trop et une expiration 14 jours avant.
- [x] **P3. Fichiers joints.** Les images sont déjà débarrassées de leur position GPS par la conversion. Vérifier aussi PDF, documents, photos jointes telles quelles et contenu des ZIP : position, auteur, secrets.
- [x] **P4. Automatismes GitHub.** Fixer les modules utilisés sur une version exacte, séparer l'étape qui peut écrire de celle qui installe des paquets, contrôler les bibliothèques Rust et Android chaque semaine.
- [x] **P5. Contenu venu d'ailleurs.** Jeu d'essai de README, PDF, SVG, pages et adresses `babel://` piégés, rejoué à chaque version.
- [x] **P6. Guide de mise en route** : double authentification et codes de secours du compte GitHub.

---

## Lot 2 : nouvelle archive chiffrée (0.6)

**Fait dans la 0.6.0, le 31 décembre 2026.** Reste la conversion de la vraie archive, qui attend l'accord de l'utilisateur.

Le lot le plus délicat : rien d'autre ne commence avant qu'il soit solide. Il se développe et s'essaie sur `babel-test`, jamais sur la vraie archive.

### A1. Un seul moteur pour tous
- [x] Chiffrement, format, lieux et conflits écrits une fois en Rust, puis utilisés par Windows, Android et la ligne de commande, et par le serveur au lot 3. L'écrire deux fois, ce serait deux fois plus de risques de se tromper.
- [x] **À essayer en premier** : le faire tourner dans l'app Android, et mesurer l'APK. Résultat : 5,9 Mo pour l'APK, sous les 8 Mo prévus. La version Kotlin de secours n'est pas nécessaire.

### A2. Le format de l'archive
- [x] **Objets** : chaque texte, image ou fichier est compressé, puis chiffré avec `age`, un format public et répandu. Jamais de chiffrement maison.
- [x] **Noms** tirés d'une empreinte secrète : un même fichier n'est gardé qu'une fois, sans que le nom trahisse le contenu. Rangés dans 256 dossiers. Tailles arrondies.
- [x] **Catalogue** : un par grand rayon, chiffré, plus un **journal** où chaque changement ajoute une petite entrée. Le journal est fondu dans le catalogue tous les 200 changements.
- [x] **Publication en une fois** : on n'accepte un changement que si personne n'a écrit entre-temps. Coupure au milieu : rien n'a changé.
- [x] **Remplacement ou retour en arrière** par quelqu'un d'autre : chaque état est authentifié par la clé de l'archive et numéroté, une anomalie est signalée.
- [x] **Recherche** : index refait à chaque ouverture et à chaque changement, hors de l'affichage. Pour 10 000 fiches, il est prêt trop vite pour qu'il soit utile de le garder sur le disque. Les longues listes n'affichent que ce qui est à l'écran.
- [x] Format décrit en entier dans `docs/ARCHIVE.md`, assez précisément pour écrire un autre lecteur.
- **Prêt quand** : l'outil `age` officiel ouvre n'importe quel objet, et 10 000 fiches tiennent les budgets de sobriété. *Vérifié : voir [Mesures](MESURES.md). Un [lecteur indépendant](../outils/lire-archive.mjs), écrit d'après la description seule, trouve les mêmes octets.*

### A3. Les clés
- [x] Une clé par lieu. Elle est elle-même enfermée pour chaque appareil, dans le coffre-fort de Windows ou d'Android. Ouvrir un lieu n'ouvre pas les autres.
- [x] **Phrase de secours** : 8 mots tirés au hasard par l'app, à imprimer. Pas de mot de passe choisi à la main : c'est là que les coffres se font casser.
- [x] La création n'est terminée qu'après avoir retapé trois mots de la phrase. Rappel tant qu'il n'existe qu'un seul moyen de rentrer.
- [x] **Ajouter un appareil** : QR affiché par un appareil déjà connecté, ou phrase de secours.
- [x] **Retirer un appareil** : nouvelle clé pour la suite, et tout rechiffrer sur demande.

### Stockage compact
Mesuré le 30 décembre 2026 sur les fichiers de l'archive. Un format unique ne ferait presque rien gagner, car images, sons et vidéos sont déjà compressés. D'où un format par type de contenu.

| Contenu | Aujourd'hui | Le plus compact essayé | Choix |
|---|---|---|---|
| 27 images WebP | 1 057 Ko | 582 Ko en AVIF, qualité 60 | AVIF pour les nouvelles photos, après contrôle à l'œil |
| 3 fichiers STL | 759 Ko | 28 Ko en maille compacte | Un petit format à nous, `.maille` |
| Textes et catalogue | Lisibles | Compressés avant chiffrement | A2 |

Pour 10 000 fiches à 2 images, compter environ 430 Mo en AVIF contre 780 en WebP. GitHub recommande de rester sous 10 Go. Le cache des appareils reste plafonné à 300 Mo, hors contenu gardé exprès.

- [x] **Images** : encodage AVIF par le moteur commun, WebP en secours. Une capture avec du texte reste en WebP si elle devient moins nette. Ne pas réencoder les images déjà là.
- [x] **Mailles** : sommets uniques, triangles en indices, octets rangés par plan, compressés. À l'ajout, comparer triangle par triangle ; à la moindre différence, garder l'original. Téléchargement en STL en un clic.
- [x] **Gros fichiers** : au-delà de 1 Mo sur GitHub, dans une Release, qui accepte 1 000 fichiers de 2 Gio. Découpés en morceaux chiffrés : une vidéo se lit sans tout télécharger. La lecture partielle d'une Release privée a été vérifiée.
- [x] **Petites données changeantes** (cases cochées et réglages partagés aujourd'hui, favoris, révisions et rappels plus tard) : dans le journal de A2. Les changements rapprochés partent ensemble, 5 secondes après le dernier.
- [x] Ce qui ne concerne qu'un appareil (fiches ouvertes, taille du texte, météo, IA) reste sur l'appareil.

### 60. Sous-rayons
- [x] Autant de niveaux que voulu : `jeux/mods/minecraft/`. Un nom nouveau crée le rayon.
- [x] Fil « Jeux > Mods > Minecraft » en haut, menu qui se déplie, compteurs qui additionnent. Déplacer une fiche ou un rayon entier sans casser un lien : l'identifiant ne dépend pas du dossier.
- [x] Chercher dans un rayon cherche aussi dessous.
- [x] Fait avec A2, car le catalogue doit connaître les niveaux dès le départ. À l'export en clair, raccourcir les chemins trop longs pour Windows.

### 31. Historique d'une fiche
- [x] **Versions précédentes** sur la fiche : date, différences en couleur, **Revenir à cette version**. Revenir crée une nouvelle version, rien n'est perdu.
- [x] Afficher les 20 dernières versions, sur 30 jours au plus. Durée réglable. Le journal de A2 donne la liste sans rien stocker de plus.
- [x] Dossier : les versions trop vieilles sont vraiment effacées, tout seul. Le serveur s'en servira au lot 3.
- [x] GitHub garde les anciennes versions chiffrées dans son historique. **Alléger** repart d'un historique neuf : copie vérifiée d'abord, confirmation claire, jamais automatique.
- **Prêt quand** : une fiche avec image modifiée trois fois retrouve chacune de ses versions, sur PC et téléphone.

### 32. Corbeille
- [x] Supprimer garde les objets 30 jours, puis les efface. Remise en place à l'identique, sans copie en plus.
- [x] Une page de Réglages, avec le temps restant. Au lot 3, elle réunira celles de tous les lieux.
- **Prêt quand** : une fiche avec images et gros fichier revient à l'identique, même si une autre a pris son nom entre-temps.

### A4. Passer de l'archive actuelle à la nouvelle
- [x] Copie complète d'abord. Conversion vers un **dépôt neuf**, puis comparaison fiche par fiche, image par image.
- [x] Le jeton actuel ne vise que l'ancien dépôt : guider vers un jeton limité au nouveau, en écriture.
- [x] Les parcours deviennent des fiches à étapes (201).
- [x] L'ancienne archive reste intacte et en lecture seule tant que l'utilisateur n'a pas dit le contraire.
- [ ] Les fiches en clair restent dans l'historique de l'ancien dépôt : les effacer demande un accord à part, après au moins un mois d'usage. Elles ont déjà été rendues anonymes, donc rien ne presse.
- [x] Une app 0.5 ou plus ancienne demande la mise à jour et n'écrit rien.
- **Prêt quand** : 49 fiches sur 49 sont identiques une fois déchiffrées, sur PC et téléphone. *Vérifié avec les 18 fiches de la bibliothèque d'essai. À faire sur la vraie, avec l'accord de l'utilisateur.*

### A5. Ne jamais être enfermé
- [x] Outil `babel` en ligne de commande, un seul fichier sans installation : lire, chercher, ajouter, vérifier, exporter.
- [x] **Exporter en clair**, depuis l'app ou l'outil : dossiers, `README.md`, images, fichiers, et une page `index.html` pour parcourir. Il suffit de n'importe quelle copie et de la phrase.
- **Prêt quand** : sur un PC sans Babel ni GitHub, une copie et la phrase redonnent toute la bibliothèque lisible.

---

## Lot 3 : ranger son archive où l'on veut (0.7)

### L1. Choisir le lieu
- [ ] Réglages > **Lieux** : ajouter, renommer, voir la place prise, l'état et la dernière copie.
- [ ] **Ranger dans** : par rayon, par sous-rayon ou par fiche. Un lieu par défaut pour les nouvelles. **Types sensibles** : journal, abonnements, factures, inventaire, mesures, adresses privées, soirées avec d'autres personnes. Pour eux, l'app propose le coffre, sinon un lieu sensible.
- [ ] **Déplacer** vers un autre lieu : copier, vérifier l'empreinte, puis seulement retirer. Coupé au milieu, l'app reprend sans perte ni doublon.
- [ ] Dire que les anciennes versions chiffrées restent dans l'historique de GitHub jusqu'à l'allègement de l'idée 31.
- [ ] Lien vers une fiche d'un lieu injoignable : « Fiche non disponible ici », sans son titre.
- [ ] Rien n'est gardé des fiches d'un lieu injoignable, sauf si l'on a choisi **Garder sur cet appareil** (38). Coupé par défaut hors de GitHub.
- [ ] Écrire vers un lieu injoignable passe par la file d'envoi de l'idée 40.
- [ ] Favoris, rappels, révisions et place dans une collection sont rangés **dans le lieu de la fiche**. Une collection à cheval sur deux lieux ne montre donc que ce qui est joignable.
- [ ] Tant que les copies de secours du lot 4 n'existent pas, prévenir : un lieu hors GitHub n'a qu'un seul exemplaire.
- **Prêt quand** : serveur éteint, aucune trace de ses fiches dans l'app, dans GitHub ni dans le cache ; serveur rallumé, tout revient en moins de 5 secondes.

### 38, 40. Lire et écrire hors ligne
- [ ] **Lire** : **Garder sur cet appareil** pour un lieu, un rayon, une fiche ou les favoris, avec la taille annoncée. Fichiers joints en option. Rangé hors du cache de 300 Mo, qui peut se vider. Mise à jour en Wi-Fi seulement, par défaut.
- [ ] **Écrire** : file d'envoi sur l'appareil, une par lieu, visible et modifiable. Envoi au retour du réseau, en reprenant la gestion des conflits existante.
- **Prêt quand** : trois fiches créées en mode avion partent dans l'ordre, une seule fois, même si l'app est fermée au milieu.

### P7. Copies sur les appareils chiffrées
- [ ] Cache, brouillons, file d'envoi, index de recherche et contenu gardé hors ligne, avec une clé rangée dans Windows ou Android. Aujourd'hui, sur le PC, les fiches lues sont en clair dans le cache. Coût mesuré avant et après.

### L2. Dossier
- [ ] Un dossier du PC, un disque externe ou un partage réseau. Disque débranché : même règle que pour un serveur injoignable.
- [ ] Bibliothèque sans compte GitHub possible dès le premier démarrage : **En ligne sur GitHub** ou **Sur cet appareil**.

### L3. Serveur Babel
- [ ] Un petit programme, le même pour Windows et Linux, avec une recette pour un conteneur. **Il ne sait pas lire l'archive** : il ne reçoit jamais les clés. Volé ou piraté, il ne livre que du chiffré.
- [ ] Jumelage par QR ou code à usage unique, valable 5 minutes. Un accès par appareil, retirable. Essais répétés bloqués.
- [ ] Échanges chiffrés, avec l'identité du serveur vérifiée par le QR : pas de certificat à installer ni d'avertissement à ignorer.
- [ ] Moins de 20 Mo de mémoire et 0 % du processeur au repos. Mises à jour signées comme l'app.

### L4. Réseau local
- [ ] Sur PC : **Ouvrir cette archive sur mon réseau**, coupé par défaut, avec la liste des appareils connectés.
- [ ] N'écoute que sur le réseau choisi, et refuse toute adresse publique. Babel n'ouvre jamais de port sur la box et ne le conseille jamais.
- [ ] Trouver le serveur tout seul sur le réseau, en option. Wi-Fi public : rien ne s'annonce.

### L5. De l'extérieur, par Tailscale
- [ ] Le serveur écoute aussi sur son adresse Tailscale, joignable seulement par ses propres appareils. L'app essaie l'adresse locale, puis celle de Tailscale, sans réglage à changer en sortant.
- [ ] Guide pas à pas : limiter l'accès à ses appareils et au seul port de Babel. WireGuard ou un autre réseau privé marche pareil, avec une adresse à saisir.
- [ ] Ne jamais utiliser Funnel, la fonction de Tailscale qui ouvre un service à tout Internet. L'app le signale si elle le détecte.
- [ ] À savoir : activer les certificats HTTPS de Tailscale publie le nom de la machine dans un registre public. Babel n'en a pas besoin, L3 a déjà le sien.
- **Prêt quand** : téléphone en 4G avec Tailscale, une fiche du serveur s'ouvre ; Tailscale coupé, elle disparaît ; un appareil non jumelé du même réseau est refusé.

### L6. Le téléphone comme lieu
- [ ] Une archive entière rangée sur le téléphone, avec ou sans autre lieu.
- [ ] L'ouvrir au PC par le réseau local : à la demande, avec une notification visible. Android peut couper une app qui travaille en arrière-plan et limite certains de ces services à 6 heures par jour. Pour un accès permanent, conseiller un PC ou un serveur.
- [ ] Rappeler qu'un téléphone se perd ou se casse : proposer aussitôt une copie ailleurs.

### 202. Migrer d'un lieu à un autre
Demandé le 31 décembre 2026. L1 déplace une fiche ou un rayon à la fois ; ici, on change d'installation.

- [ ] **Un seul mécanisme pour tous les trajets** : GitHub, dossier, serveur, téléphone, dans les deux sens. Le format est le même partout, donc aucun code propre à un trajet : un lieu ajouté plus tard en profite tout de suite.
- [ ] **Choisir quoi** : toute l'archive, des rayons, des étiquettes, des fiches, ou seulement les gros fichiers. Par exemple, les textes restent sur GitHub et les fichiers lourds vont sur le serveur.
- [ ] **Choisir comment** : **Déplacer**, ou **Copier** pour essayer un nouveau lieu sans quitter l'ancien.
- [ ] **Avant de partir** : nombre de fiches, taille, place libre à l'arrivée, limites du lieu (taille des fichiers sur GitHub), durée estimée. Alerte si un contenu sensible part vers GitHub.
- [ ] Pendant : en arrière-plan, avec pause et vitesse limitée. Coupée, la migration reprend où elle en était. Chaque objet est vérifié à l'arrivée ; rien n'est retiré du départ avant la fin et un accord. L'archive reste utilisable.
- [ ] Même fiche déjà à l'arrivée : identique, elle est passée ; différente, l'app montre les deux et demande.
- [ ] Liens, historique, corbeille, favoris et collections suivent. Chaque lieu a ses clés : le contenu est rechiffré sur l'appareil, jamais envoyé en clair.
- [ ] Partir de GitHub pour de bon : proposer l'allègement (31) ou la suppression du dépôt, qui reste un geste de l'utilisateur. Dire que d'anciennes versions chiffrées y restent sinon.
- [ ] Les appareils jumelés apprennent seuls le nouveau lieu. La même chose en ligne de commande : `babel migrer <de> <vers>`, avec un essai à blanc.
- **Prêt quand** : une archive fait GitHub, serveur, dossier, téléphone, puis revient sur GitHub, avec des coupures en route, et son export en clair est identique à celui du départ.

---

## Lot 4 : copies, coffre et protections (0.8)

Aucune donnée qui n'existe nulle part ailleurs ne va dans un lieu hors GitHub avant la fin de l'idée 92. L'idée 185 peut glisser sans bloquer la suite.

### 92. Copies de secours, relisibles sans GitHub
- [ ] Chaque lieu peut avoir une ou plusieurs copies : autre disque, serveur, clé USB, ou GitHub si on l'accepte. La copie est chiffrée, donc elle peut aller partout.
- [ ] **Un lieu sans copie est signalé.** Une fiche sensible rangée seulement sur le serveur maison disparaît avec son disque.
- [ ] Le serveur vient chercher la copie de GitHub avec un accès en lecture seule. Le PC ne peut donc pas l'effacer, même infecté.
- [ ] 30 copies quotidiennes et 12 mensuelles, sans répéter ce qui n'a pas changé. Alerte dans l'app après 7 jours sans copie.
- [ ] **GitHub en panne ou perdu** : l'app ouvre directement une copie, puis **Remettre en ligne** la renvoie vers un lieu neuf.
- [ ] **Relire en clair** : l'export de A5 marche sur n'importe quelle copie. En option, garder aussi une version en clair, toujours à jour, sur un disque choisi. L'app rappelle que quiconque a ce disque peut tout lire. Le coffre en est exclu, sauf demande.
- **Prêt quand** : réseau coupé, une copie s'ouvre dans l'app, s'exporte en clair et se lit dans un navigateur ; la remise en ligne redonne des empreintes identiques. Cet essai se rejoue chaque mois, app ouverte et au repos.

### 33, 183. Santé de la bibliothèque et liens morts
- [ ] Une page : lieux et leur état, dernière copie et dernier essai de relecture, lieu sans copie, accès qui expire, appareils, activité récente, place prise, consommation de l'app. Les lots suivants y ajoutent doublons et fiches à compléter.
- [ ] Chaque point à régler a son bouton. Aucun secret affiché, et la page se calcule à son ouverture.
- [ ] **Liens morts** : depuis le lot 2, GitHub ne peut plus lire les fiches. Le contrôle mensuel passe dans l'app, étalé sur plusieurs jours, seulement quand elle est ouverte et au repos. La fiche affiche « Ce lien ne répond plus » et propose la copie d'archive.org.

### 43. Verrouillage par empreinte (téléphone)
- [ ] Demande du système, code de l'écran en secours. Tout de suite, après 1 minute ou après 5. Contenu masqué dans les apps récentes.
- [ ] La lecture depuis le widget respecte ce verrou.

### 90. Coffre
Tout est déjà chiffré. Le coffre ajoute une **deuxième serrure** pour les factures, papiers et tout ce qui ferait mal en fuitant, même si quelqu'un tient l'appareil déverrouillé.

- [ ] Un lieu sensible à part, avec sa propre clé. Placé sur GitHub, il a aussi son dépôt et son jeton à part.
- [ ] **Ouverture** par Windows Hello ou empreinte, comme 43. Fermeture après 5 minutes, à la mise en veille et au verrouillage.
- [ ] Fermé, il se comporte comme un lieu injoignable. Ouvert, ses fiches restent hors du widget, des miniatures, de l'IA et du partage.
- [ ] L'expliquer sans promettre l'impossible : phrase et appareils perdus, contenu perdu pour toujours ; appareil infecté pendant que le coffre est ouvert, contenu lisible ; un lieu voit encore les dates et le volume.
- **Prêt quand** : une recherche des textes d'essai dans les lieux, le cache et les journaux ne trouve rien, et une relecture de sécurité dédiée n'a plus de remarque.

### 185. Clé physique
- [ ] En option, ouvrir le coffre avec une clé USB ou NFC, à la place ou en plus de l'empreinte. Compatibilité avec `age` à vérifier d'abord.
- [ ] Deux clés enregistrées, ou la phrase de secours vérifiée : une clé se perd.

### P8 à P10. Protections, suite
- [ ] **P8. Copier sans laisser de trace** : une valeur sensible quitte le presse-papiers après 30 secondes, et le coffre n'apparaît pas dans les captures d'écran.
- [ ] **P9. Appareils** : liste par lieu avec dernière activité, et **Téléphone perdu**, qui guide pour couper son accès, le retirer des clés et changer celles-ci.
- [ ] **P10. Activité** : dernières modifications par appareil. Une publication faite hors de Babel est signalée.

### 187. Mode voyage
- [ ] Avant de partir, choisir les **lieux** à retirer du téléphone. Fiches, cache, recherche et clés de ces lieux sont effacés de l'appareil. Ils disparaissent aussi de Réglages : rien n'indique qu'il en manque.
- [ ] Pour un rayon seul, l'app propose de le déplacer d'abord vers un autre lieu. Sans cela, le téléphone garderait la clé et pourrait le retélécharger : ce ne serait qu'une illusion.
- [ ] Retour par l'approbation d'un autre appareil ou la phrase de secours. **Refuser de partir** s'il n'existe aucun autre moyen de les récupérer, ou si des envois sont en attente.
- [ ] Marche à distance si le téléphone est perdu, dès qu'il se connecte, avec P9.
- **Prêt quand** : après l'activation, une fouille complète des fichiers de l'app ne retrouve ni contenu, ni titre, ni nom de lieu.

---

## Lot 5 : ajouter plus vite (0.9)

### 2. Boîte de réception
- [ ] Un champ « Noter quelque chose » en haut de l'accueil : une ligne, Entrée, c'est gardé. Lien, texte ou image.
- [ ] Les idées ne deviennent des fiches qu'au rangement, avec rayon et étiquettes proposés.
- **Prêt quand** : noter prend moins de 5 secondes, app ouverte. À faire en premier : 1, 3, 5, 54 et 58 y déposent.

### 1. Partager vers Babel (Android)
- [ ] Babel dans le menu Partager pour texte, liens, images et fichiers. Une petite fenêtre : boîte de réception ou nouvelle fiche, puis retour à l'app d'origine.
- [ ] Fichier copié dans l'espace privé avant de rendre la main : l'accès donné par Android est temporaire.
- **Prêt quand** : un lien de navigateur, une photo et trois images d'un coup arrivent bien, même hors ligne.

### 3, 163. Note rapide et icône près de l'horloge (Windows)
- [ ] **Icône**, en option : note rapide, favoris, état des lieux. Fenêtre fermée, moins de 10 Mo et 0 % du processeur.
- [ ] **Raccourci global**, en option, qui demande l'icône : une petite fenêtre au-dessus du reste. Déjà pris par un autre programme : le dire, et en proposer un autre.

### 4, 164. Ajouter un fichier depuis Windows
- [ ] **Glisser** marche déjà dans l'éditeur, à étendre à toute l'app. Sur un rayon, crée la fiche dedans ; sur une fiche ouverte, ajoute le fichier. Titre tiré du nom, rayon deviné par type.
- [ ] **Clic droit**, en option : **Ajouter à Babel** sur un fichier ou un dossier. Retiré proprement avec l'option ou l'app.

### 5. Extension de navigateur
- [ ] Extension pour Edge et Chrome : garde le titre, l'adresse et le texte sélectionné. Elle ouvre une adresse `babel://`, donc **elle ne contient aucun jeton** et ne parle à aucun serveur.
- [ ] Secours sans extension : un favori qui fait la même chose.
- [ ] L'app montre toujours ce qui arrive et demande avant d'ajouter : n'importe quel site peut ouvrir ces adresses.

### 6. Lien YouTube
- [ ] Titre, chaîne et miniature par le service public oEmbed de YouTube, vérifié sans clé. Lecture dans YouTube, pas dans Babel.
- [ ] Même geste pour les autres pages : titre et image d'aperçu.

### 58. Dossier surveillé (Windows)
- [ ] Un ou plusieurs dossiers, coupé par défaut. Chaque nouveau fichier arrive dans la boîte de réception, rien n'est envoyé sans validation.
- [ ] Windows prévient l'app : aucun balayage régulier. Les téléchargements en cours sont ignorés.

---

## Lot 6 : écrire (0.10)

### 9, 101. Dupliquer, et modèles guidés
- [ ] **Dupliquer** ouvre l'éditeur prérempli, sans dates ni gros fichiers.
- [ ] **Garder comme modèle**, ou en créer un : questions posées une par une, champs, sections, étiquettes et rayon par défaut. Quelques modèles sont fournis. Synchronisés entre appareils.

### 102. Commandes `/`
- [ ] Taper `/` ouvre un menu : image, tableau, étape, liste à cocher, encadré, code, lien, date, formule. Filtré en tapant, utilisable au clavier et au doigt.
- [ ] `/formule` accepte l'écriture LaTeX. L'affichage des formules ne se charge que sur les fiches qui en contiennent.

### 103. Lier avec `@`
- [ ] `@` puis quelques lettres propose les fiches. Le lien suit l'identifiant : renommer ou déplacer la fiche ne le casse pas. C'est la base de la carte des liens (18). En bas de fiche, celles qui pointent vers elle.
- [ ] Vers une fiche d'un lieu injoignable : la règle de L1 s'applique, sans titre.

### 26, 108. Tableaux
- [ ] **Coller** depuis Excel, Calc ou une page web : converti en tableau dans le texte, ou en fichier CSV s'il est grand.
- [ ] **Fichier CSV** dans la fiche : éditer, trier, filtrer, ajouter lignes et colonnes. Totaux et moyennes en bas de colonne, sans formules libres : pour cela, un vrai tableur.

### 109. Déplacer les étapes
- [ ] Glisser une étape, une section ou une ligne ; boutons monter et descendre pour le clavier et le téléphone. Les numéros se refont.

### 41, 107. Aperçu en direct et plein écran
- [ ] L'aperçu existe, mais remplace le texte. Le mettre à côté quand la fenêtre est assez large, défilement lié. Sur téléphone, garder la bascule.
- [ ] **Sans distraction** : plein écran, texte centré, rien d'autre. Le même éditeur, sans composant en plus.

### 56, 105. Capturer et annoter une image
- [ ] **Capturer** (Windows) : l'outil de Windows, déjà là, ouvert depuis l'éditeur ou la note rapide. L'image revient dans la fiche.
- [ ] **Annoter** : flèches, cadres, numéros, texte, surlignage et flou, sur n'importe quelle image et sur téléphone aussi. L'original n'est gardé que si on le demande ; le flou et les caches sont **vraiment effacés** de l'image, pas posés dessus.

### 104. Blocs réutilisables
- [ ] Un passage écrit une fois, affiché dans plusieurs fiches, modifié à un seul endroit. Liste des fiches touchées avant de valider. Détacher une copie en un clic.
- [ ] Un bloc ne sert qu'aux fiches de son lieu : sinon, il manquerait ou fuirait quand un lieu est injoignable.

### 106. Orthographe
- [ ] L'éditeur demande déjà la correction au système : vérifier qu'elle marche en français sur Windows et Android. Aucun correcteur embarqué, donc aucun poids. Dictionnaire de mots à soi si le système le permet.

---

## Lot 7 : retrouver, organiser, confort (0.11)

### 113. Palette et raccourcis
- [ ] Une palette pour tout faire en tapant : ouvrir une fiche, lancer une commande, changer un réglage. Chaque commande y montre son raccourci.
- [ ] Raccourcis complets, tous modifiables au même endroit, y compris celui de 3, avec détection des doublons et retour aux choix d'origine. Aide avec `?`.
- [ ] **Pas d'accident** : aucune lettre seule n'agit pendant qu'on écrit, rien de destructeur sans confirmation, pas de conflit avec Windows ni les claviers AZERTY, AltGr compris.
- **Prêt quand** : l'app entière s'utilise sans souris, et une heure de frappe au hasard ne supprime ni ne publie rien.

### 10, 59, 119. Favoris, à lire plus tard et collections
Un seul mécanisme : des listes de fiches, dont deux sont déjà là.

- [ ] **Collections** : titre, image et ordre. Une fiche peut être dans plusieurs, sans copie. Collection automatique au choix : « étiquette jeu, ajoutée cette année ».
- [ ] **Favoris** : étoile sur la carte et la fiche, en haut de l'accueil, ordre à la main.
- [ ] **À lire plus tard** : temps de lecture estimé, et reprise à la bonne ligne.

### 11. Fiches récentes, au choix
- [ ] Réglage : **Rien**, **Modifiées**, **Ouvertes et modifiées**. Les fiches ouvertes restent sur l'appareil, avec un bouton pour effacer.

### 14, 64. Tri et vues d'un rayon
- [ ] **Tri** : nom, ajout, modification, taille.
- [ ] **Vue** : **Liste**, **Affiches** ou **Tableau**. Le tableau range les fiches par état : colonnes renommables, glisser de l'une à l'autre, bouton équivalent sur téléphone. Jamais activé tout seul.
- [ ] Les deux se retiennent par rayon. Une fiche avec des tâches peut aussi s'afficher en tableau.

### 114. Recherche avancée
- [ ] `rayon:jeux`, `etiquette:mod`, `avant:2025`, `a:image`, `lieu:serveur`, `-mot`, `"phrase exacte"`. Mêmes filtres en boutons, pour ne rien avoir à retenir.

### 12, 13. Recherche dans les PDF et les images
- [ ] **PDF** : texte extrait une fois, à l'ajout, et rangé à part. Résultat avec le passage et la page.
- [ ] **Images** : reconnaissance de texte intégrée à Windows, rien à installer, rien n'est envoyé. Les images ajoutées du téléphone sont lues à la prochaine ouverture sur le PC.
- [ ] Même détecteur de secrets que pour les guides : une capture qui montre un jeton est signalée avant l'envoi, ce que l'app ne sait pas faire aujourd'hui.
- **Prêt quand** : recherche en moins de 300 ms sur 2 000 documents, les textes étant chargés par rayon et à la demande.

### 61, 115. Modifier plusieurs fiches à la fois
- [ ] **Choisir** : à la case, au clavier, par rayon, étiquette, collection ou résultat de recherche.
- [ ] **Agir** : rayon, étiquettes, état, collection, archivage, ou **rechercher et remplacer** un texte.
- [ ] Liste de tous les changements avant de valider, chacun se décoche. Une seule publication par lieu, annulable après. Le coffre est toujours exclu.

### 16. Étiquettes
- [ ] Page avec le nombre de fiches par étiquette. Renommer, fusionner ou supprimer, avec le même aperçu et la même annulation que 61. Repérer les presque pareilles, comme « jeu » et « jeux ».

### 65. Deux fiches côte à côte
- [ ] Ouvrir n'importe quelle fiche à droite de celle qu'on lit, séparation déplaçable.
- [ ] **Modifier l'une ou l'autre, ou les deux**, sans fermer l'autre. Glisser un passage, une image ou un fichier de l'une à l'autre. Chaque côté garde son brouillon.
- [ ] Option pour surligner les différences. Sur téléphone, bascule d'une fiche à l'autre d'un geste.

### 62. Doublons
- [ ] Même adresse, même fichier ou titre très proche : signalés à l'ajout et dans la page Santé (183). Fusion côte à côte avec 65, les liens suivent.

### 116. Aperçu au survol
- [ ] Titre, image et résumé au survol d'un lien, appui long sur téléphone. Aucun chargement en plus : ces données sont déjà dans le catalogue.

### 117, 121. Onglets, et reprendre où l'on était
- [ ] Plusieurs fiches ouvertes, déplaçables. Un onglet caché libère sa mémoire et se recharge à l'affichage.
- [ ] En option, coupé par défaut : l'app se rouvre avec la même page, la même position et les mêmes onglets. Jamais une fiche du coffre.

### 118. Surligner et annoter
- [ ] Remarques personnelles posées sur un passage, rangées à part : le texte de la fiche ne change pas. Exclues du partage. Si le passage disparaît, la remarque reste, signalée comme détachée.

### 66. Apparence des rayons, réglable
- [ ] Couleur, icône, salle et phrase par rayon et sous-rayon, ou choix automatique. Couleurs contrôlées pour rester lisibles.

### 19. Listes à cocher
- [ ] Les lignes `- [ ]` de n'importe quelle fiche se cochent sans passer par l'éditeur. Ajouter, déplacer, tout décocher.
- [ ] Deux appareils en même temps : fusion ligne par ligne.
- **Prêt quand** : des courses cochées sur le téléphone hors ligne et complétées sur le PC finissent identiques des deux côtés, sans rien perdre.

### 39. Étape par étape
- [ ] Une étape numérotée à la fois, en grand, avec son image. Suivant, précédent, reprise là où on s'était arrêté. Écran gardé allumé.
- [ ] Pour les procédures, les recettes et les parcours.

### 35, 63. Rappels et calendrier
- [ ] **Rappel** : date et répétition sur une fiche. Notification Android même app fermée ; notification Windows si l'icône de 163 est active ; liste sur l'accueil dans tous les cas.
- [ ] **Calendrier** : mois et liste, avec rappels, garanties, abonnements, entretiens, anniversaires, sorties. Chaque type se masque.
- [ ] Export vers un agenda.

### 110, 186. Notes éphémères et effacement automatique
Pour ce qui ne sert qu'un temps : code Wi-Fi d'invité, billet, copie de papier.

- [ ] **Effacer le** : une date, une durée, ou après un événement. Sur une note, une fiche entière ou un seul champ.
- [ ] Rappel la veille, avec **Garder**. Une fiche effacée ainsi ne passe pas par la corbeille.
- [ ] **Dire ce qui reste** : sur un dossier ou un serveur, l'effacement est réel ; sur GitHub, la version chiffrée reste dans l'historique jusqu'à l'allègement. Les copies de secours déjà faites la gardent jusqu'à leur remplacement, un an au plus. Pour ce type de fiche, proposer un lieu hors GitHub et l'exclure des copies.

### 42, 198. Taille du texte et accessibilité
- [ ] Quatre tailles, aperçu immédiat, par appareil. Rien ne doit déborder à la plus grande, sur un écran de 360 px.
- [ ] Contraste élevé, espacement, animations réduites, lecteur d'écran. Police adaptée à la dyslexie, téléchargée seulement si on l'active.

### 44. Widget Android
- [ ] Deux formats : **Noter**, et **Noter avec favoris**. Pixel art de la tour choisie en fond. Appareil verrouillé : aucun titre affiché si 43 est actif.

---

## Lot 8 : vie quotidienne (0.12)

Une fiche gagne un champ facultatif `modele` : `recette`, `media`, `inventaire`, `vocabulaire`, et d'autres au fil des lots. Sans ce champ, rien ne change. Les champs propres à chaque modèle sont dans l'en-tête.

### 81. Étiquettes QR et tags NFC
- [ ] **QR** : planche à imprimer ou étiquette seule, avec titre. Scanné par Babel ou par l'appareil photo.
- [ ] **NFC (téléphone)** : bouton **Écrire sur un tag** sur la fiche, on approche, c'est relu et vérifié. Effacer et verrouiller en option ; le verrouillage est définitif et le dit.
- [ ] **Au choix, ce que fait le tag** : ouvrir la fiche, la lancer étape par étape, cocher une ligne, noter un entretien ou un arrosage comme fait, montrer le contenu d'un carton, retirer du filament d'une bobine, une fois 30 fait, ou **lancer une action**.
- [ ] **Actions**, comme allumer une lampe : un appel vers Home Assistant ou un appareil de la maison, réglé sur le téléphone. **Le tag ne contient qu'un numéro**, jamais l'adresse, le mot de passe ni la commande. Perdu ou copié, il n'apprend rien, et un tag inconnu ne lance rien.
- [ ] Par action : confirmation, seulement en Wi-Fi maison, ou immédiate. Une action qui ouvre une porte demande toujours l'empreinte.
- [ ] Limites à dire : Android lit en général les tags écran déverrouillé, et un iPhone ne saura pas lire ces tags.
- **Prêt quand** : dix lectures sur dix ouvrent la bonne fiche, app fermée, et une lampe d'essai s'allume en moins de 2 secondes.

### 53. Code-barres
- [ ] Un seul lecteur pour tout, par la caméra du téléphone : c'est celui qui lit déjà les QR de jumelage. Au PC, on tape le numéro.
- [ ] Livre : ISBN, puis Open Library ou la BnF, source que 23 reprendra. Aliment : Open Food Facts, pour 127.
- [ ] Jeux et films : aucune base libre et fiable repérée. Le code est gardé et le titre se cherche à la main.

### 21. Recettes
- [ ] Nombre de personnes ajustable, quantités recalculées et arrondies proprement (pas « 1,33 œuf »). Ingrédients vers une liste à cocher. S'appuie sur 39 pour cuisiner.

### 126. Courses par rayon et par magasin
- [ ] Rayons du magasin dans l'ordre où l'on passe, réglable **pour chaque magasin**. Un article peut appartenir à un magasin précis, ou à tous.
- [ ] L'app retient où chaque article a été rangé la dernière fois. Prix noté en option. Fonctionne hors ligne.

### 127. Garde-manger
- [ ] Quantité en poids, volume ou unités, avec conversions simples. Endroit, date de péremption, date d'ouverture, seuil bas. Même base que l'inventaire (22).
- [ ] « À finir bientôt », recettes possibles avec ce qu'il y a, retrait automatique quand un plat est fait, ajout aux courses sous le seuil. Ajout au code-barres (53).

### 125. Menus de la semaine
- [ ] Avec 21, 126 et 127 : glisser des recettes sur les jours, midi et soir, nombre de personnes par repas. La liste de courses se fait toute seule, moins ce qu'il y a déjà dans le garde-manger.

### 22, 129, 130, 160. Inventaire : maison, cartons, atelier et prêts
Un seul inventaire, avec des vues différentes : par pièce, par carton, par projet.

- [ ] **Un objet** : photo, quantité, emplacement, prix, seuil bas, notice. Emplacements emboîtés : garage, étagère, carton 3.
- [ ] **Maison** : achat, fin de garantie, rappel avant la fin par 35. Total par pièce et export en tableau. Factures et numéros de série : seulement dans le coffre.
- [ ] **Cartons et placards** : contenu avec photos, étiquette QR ou NFC par 81. Chercher un objet dit dans quel carton il est.
- [ ] **Atelier** : vis, composants et outils, avec dimensions. Ce qu'il faut pour un projet, et ce qui manque.
- [ ] **Prêts** : quoi, à qui, quand, photo avant. Rappel doux, dans les deux sens : prêté et emprunté.

### 72. Entretien de la maison et de la voiture
- [ ] Fait le, à refaire dans tant de mois ou de kilomètres, coût, facture. Rappel par 35.

### 132. Plantes
Dans Babel : rappels, photos et fiches y sont déjà. Un projet à part ne se justifiera que pour des capteurs ou l'identification par photo.

- [ ] Arrosage, engrais, rempotage, lumière, emplacement, toxicité pour les animaux, photos datées pour voir la croissance.
- [ ] Rythme différent l'été et l'hiver. « Fait » d'un geste, ou par un tag NFC sur le pot. Absence : liste pour la personne qui arrose.

### 131. Valises
- [ ] Listes selon la destination, la durée, la météo et l'activité. Modèles à soi, quantités calculées par jour, cases remises à zéro au prochain voyage.

### 134. Garde-robe et tailles
- [ ] Tailles par marque, mesures, vêtements avec photo, saison et entretien.

### 68, 70. Envies et cadeaux
- [ ] **Envies** : lien, prix visé, prix vu et date, priorité. Le prix se note à la main : le relever sur les sites marchands casse sans cesse et va souvent contre leurs règles.
- [ ] **Cadeaux** : une envie peut être pour quelqu'un. Par personne : idées, déjà offert, tailles, anniversaire avec rappel. Exclu du partage.

### 69. Lieux
- [ ] Adresse, type, note, photos, à essayer ou visité. Carte OpenStreetMap chargée seulement quand on l'ouvre, avec la source citée. Une image fixe suffit sur la fiche.

### 73. Abonnements
- [ ] Prix, période, prochaine échéance, comment résilier, total par mois et par an. Rappel avant le renouvellement.
- [ ] Aucun numéro de carte, d'IBAN ni mot de passe : l'app les refuse.

### 71. Journal
- [ ] Une ligne par jour, photo en option, retour sur le même jour des années passées. Un fichier par mois.

---

## Lot 9 : savoir, créer, jouer (0.13)

### 20, 138, 139. Réviser : mots, langues et quiz
Un seul moteur : ce qui est raté revient plus vite. Avancement synchronisé.

- [ ] **Cartes** : un tableau « mot, sens, exemple », question puis réponse, su ou pas su. Sens inversé, coller une liste depuis un tableur.
- [ ] **Langue** : conjugaisons, et prononciation par les voix du système, donc sans fichier audio.
- [ ] **Quiz** écrit dans une fiche : choix, vrai ou faux, réponse courte, trou dans une phrase.

### 137. Parcours d'apprentissage
- [ ] Un objectif, des étapes, des ressources, une progression. S'appuie sur les parcours existants, avec notes et quiz à chaque étape.

### 23. Films, séries, mangas, animés, livres, jeux, musique
- [ ] États : à voir, en cours, fini, abandonné. Note, avis, dates, et avancement : épisode, chapitre, page ou heures.
- [ ] Vue en affiches, filtres par type et état, bilan de l'année.
- [ ] Recherche dans une base : titre, puis choix dans une liste avec couverture. Titre, année, auteur et une miniature sont copiés dans la fiche ; ensuite, plus besoin de la base.
- [ ] Une source par fichier, avec la même forme, pour en remplacer une sans toucher au reste. Le nom de la source et son lien restent sur la fiche.
- [ ] Les couvertures sont exclues d'une fiche partagée.
- [ ] Tout ce qui n'est dans aucune base se saisit à la main : comics, jeux de société, podcasts.

| Type | Source | Vérifié le 30 décembre 2026 |
|---|---|---|
| Séries et animés | TVmaze | Sans clé, images autorisées en cache, licence CC BY-SA avec lien obligatoire |
| Films | Wikidata, affiche par Wikipédia | Sans clé. Affiche trouvée sur l'essai fait en anglais |
| Livres | Open Library, puis BnF | Sans clé, 1 demande par seconde. La BnF complète pour les éditions françaises |
| Mangas | MangaDex, ou Kitsu | Sans clé. MangaDex demande d'être cité et interdit la publicité. Conditions de Kitsu à lire |
| Jeux | Recherche du magasin Steam | Sans clé, mais non documentée : peut changer. RAWG en option, avec la clé de chacun |
| Musique | MusicBrainz | Occupé à chaque essai : à revérifier |

Écartés : **AniList**, dont les conditions interdisent les apps de suivi de mangas et d'animés ; **TMDB**, voir D4 ; Google Books, qui a refusé la demande sans clé.

- **Prêt quand** : dix titres connus par type donnent le bon résultat dans les trois premiers, et une base en panne laisse saisir à la main.

### 148, 153. Bibliothèque Steam et temps de jeu
- [ ] Jeux installés trouvés sur le PC, sans compte. Bibliothèque entière en option, avec la clé de chacun : conditions à vérifier. Fiches de 23, sans doublon, relançable.
- [ ] Temps de jeu repris de Steam quand c'est possible, sinon noté à la main. Statistiques par jeu et par an. Aucun programme ne surveille les jeux.

### 149. À quoi jouer ce soir ?
- [ ] Temps disponible, nombre de joueurs, envie, installé ou non. Trois propositions, pas une liste de cent.

### 150, 151, 152. Autour d'un jeu : mods, réglages et builds
- [ ] **Mods** : ordre d'installation, versions compatibles, liens, réglages. Repérer un mod à revoir après une mise à jour du jeu.
- [ ] **Réglages** : graphismes, touches, sensibilité, par jeu et par PC. Fichiers gardés, remise en place après confirmation et copie de l'ancien.
- [ ] **Builds et guides** : plusieurs par jeu, épinglés, avec la version du jeu. Comparaison par 65.

### 154. Soirées jeux
- [ ] Date, participants, jeux, scores, photos, classement.

### 24, 143. Extraits de code et prompts
- [ ] Un bloc de code ou un prompt avec un titre devient un extrait. Page qui les réunit tous, copie en un clic, filtre par langage ou usage.
- [ ] Un repère comme `<IP_DU_SERVEUR>` ou `<SUJET>` demande sa valeur avant la copie. La valeur reste sur l'appareil.
- [ ] Pour un prompt : variantes, et note du résultat obtenu.

### 142. Journal de bugs
- [ ] Ses propres problèmes, tous sujets confondus : symptôme, message exact, cause, solution, version. Coller un message d'erreur retrouve la fois précédente. Le journal technique de l'app est au lot 1.

### 25, 146. Audio, vidéo et banque de sons
- [ ] Lecteur dans la fiche, lecture sans tout télécharger, vitesse, reprise. Notes avec un temps cliquable.
- [ ] **Banque de sons** : écoute immédiate, étiquettes, durée, licence. Glisser vers un autre logiciel.
- [ ] Avertir quand un fichier est lourd pour sa durée. La conversion passe par ffmpeg s'il est installé ; Babel ne l'embarque pas.

### 147. Partitions et accords
- [ ] Accords au-dessus des paroles, transposition, défilement automatique, PDF. Pour ses propres textes et ce qu'on a le droit de garder ; exclus du partage par défaut.

### 144. Nuanciers
- [ ] Palettes, copie en plusieurs formats, extraction depuis une image, contraste vérifié. Utilisables dans 66 et 93.

### 145. Polices
- [ ] Aperçu avec son propre texte, licence notée, installation par Windows après un clic.

### 76. Schémas
- [ ] Schémas écrits en Mermaid, un format texte répandu, et dessin libre enregistré en SVG. Éditeur chargé seulement à l'usage.

### 67, 123, 162. Projets, frise, avant et après
- [ ] **Projet** : étapes, budget prévu et dépensé, matériel, photos datées, fiches liées. Avancement calculé par les cases cochées.
- [ ] **Frise** : un projet, une étiquette ou un rayon sur une ligne du temps. Exemple : achat de l'imprimante, premier modèle, casque terminé. La Grande Tour reprendra ce moteur.
- [ ] **Avant et après** : deux photos, un curseur. Recalage simple si le cadrage a bougé.

### 141. Mes dépôts GitHub
- [ ] Tickets, versions et état des contrôles de ses dépôts, réunis. Une demande par ouverture au plus, rien en arrière-plan.
- [ ] Jeton à part, en lecture seule et sur les dépôts choisis : celui de l'archive reste limité à l'archive (P2).

---

## Lot 10 : importer et relier (0.14)

### 34. Nouvelle version d'un outil
- [ ] Une vérification par jour au plus, sur les fiches GitHub, puis winget sur le PC. Section « Nouvelles versions » de l'accueil, notes de version, silence par fiche.

### 52. Importer ses notes
- [ ] Obsidian et dossier Markdown, liens internes et images compris. Notion et Google Keep par leur export officiel.
- [ ] Aperçu avant, choix fiche par fiche, contrôle des secrets, une publication par lot. Relancer l'import ne crée pas de doublon.

### 55. Garder une page web
- [ ] Page enregistrée en un seul fichier HTML, images comprises et scripts retirés, avec l'adresse et la date. Moteur : `monolith`, licence libre sans contrainte. SingleFile est très bon, mais sa licence obligerait à revoir celle de Babel ; un fichier qu'il a produit s'importe sans problème.
- [ ] Affichage isolé du reste de l'app, sans aucun accès au réseau. Poids annoncé avant l'envoi. Exclue du partage.

### 57. Enregistrer un tuto (Windows)
- [ ] À chaque clic : une capture, un cadre autour de l'endroit, une étape numérotée. Pause, puis relecture complète avant d'en faire une fiche.
- [ ] Voyant toujours visible. **Le clavier n'est jamais enregistré.** Fenêtres exclues au choix, gestionnaires de mots de passe exclus d'office. Flou à la main, par 105.

### 78. Comparer un PC à son modèle
- [ ] Modèles de PC modifiables, autant que voulu : fixe, portable, PC d'un proche. **Partir de ce PC** crée le modèle, puis on ajoute ou retire.
- [ ] Trois listes : présent, manquant, en trop. Installation des manquants par winget, réglages et extensions en étapes. Rien n'est désinstallé.

### 166. LocalSend
- [ ] En option, envoyer un fichier d'une fiche par LocalSend, s'il est installé. Vérifier d'abord comment lui passer un fichier proprement ; sinon, bouton Partager du système. Rappeler que le fichier part en clair vers l'autre appareil.

### 54. Bot Discord : petit projet à part
- [ ] Un message privé ou un salon choisi, et le lien arrive dans la boîte de réception. Tourne sur le serveur maison.
- [ ] N'obéit qu'à son propriétaire. Il dépose dans une « boîte aux lettres » dont il n'a que la clé d'écriture : un bot piraté ne peut rien lire, pas même ce qu'il a déposé.

---

## Lot 11 : 3D et bobines (0.15)

### 27. Miniature des modèles 3D
- [ ] À l'ajout d'un modèle sans image, rendu par le visualiseur existant et enregistré comme couverture. Bouton pour choisir l'angle.

### 155, 156, 157, 158. Outils du visualiseur 3D
Calculs faits seulement quand un modèle est ouvert, mémoire rendue à la fermeture. Avertir au-dessus de 2 millions de triangles.

- [ ] **Mesurer** : distance entre deux points, diamètre, angle, épaisseur. Accrochage aux arêtes.
- [ ] **Couper** : plan de coupe déplaçable sur trois axes.
- [ ] **Estimer** : volume réel, remplissage et matière choisis, prix saisi ou repris de 30. Annoncé comme une estimation ; le logiciel de découpe fait foi.
- [ ] **Comparer** : deux versions superposées, matière ajoutée et retirée en couleur.

### 159. Modèles réglables
- [ ] Curseurs tirés des paramètres d'un fichier OpenSCAD, rendu par **OpenSCAD installé sur le PC**. Babel ne l'embarque pas, trop lourd. Sur téléphone, seulement les variantes déjà enregistrées.

### 161. Taille réelle dans la pièce
- [ ] À essayer d'abord : passer par la réalité augmentée d'Android, sans moteur embarqué. Vérifier que le modèle ne quitte pas l'appareil. Sinon, abandonner l'idée.

### 30. Bobines : projet à part
Un vrai suivi demande plus qu'une page de Babel : stock, impressions, coûts, étiquettes à scanner. Projet séparé, avec sa fiche dans Mes outils.

- [ ] **Étape 0** : essayer [Spoolman](https://github.com/Donkie/Spoolman) sur le serveur maison et noter ce qui manque. Décision D1.
- [ ] Stock : marque, matière, couleur, poids restant, prix, emplacement, date d'ouverture, séchage. Bobine vide pesée : le poids restant se déduit d'une pesée.
- [ ] Préremplissage par SpoolmanDB : 10 502 filaments, dont ELEGOO et Bambu Lab.
- [ ] Impressions : bobine, poids lu dans le fichier découpé, coût, réussite. Alerte avant de manquer, et « ai-je assez pour cette pièce ? ».
- [ ] Étiquette QR à coller, scannée au téléphone.
- [ ] Lecture automatique de l'imprimante : à étudier en dernier, sans promesse.
- [ ] Dans Babel : bobines presque vides, et sur une fiche 3D, bobines compatibles. Rien n'apparaît si le projet n'est pas relié.
- **Prêt quand** : les vraies bobines sont saisies en moins de 15 minutes et le poids restant est juste à 20 g près après trois impressions.

---

## Lot 12 : partager, et les autres écrans (0.16)

Ordre conseillé : le lien qui expire pose l'espace de partage, dont les amis se servent ensuite.

### 84. Livret PDF
- [ ] Choisir des fiches, une collection ou un parcours : couverture avec la tour, sommaire, pages numérotées. Reprend l'export PDF existant et ses contrôles.

### 85. Lien qui expire
- [ ] Fiche chiffrée sur l'appareil et déposée dans l'espace de partage public. La clé est dans la fin du lien, que le navigateur n'envoie à aucun serveur. Le destinataire l'ouvre sans compte.
- [ ] 1 jour, 7 jours, 30 jours ou jusqu'à annulation. Liste des liens actifs, arrêt en un clic.
- [ ] Ne pas passer par git, qui garderait le fichier après l'expiration. Le meilleur support reste à vérifier.
- [ ] Le dire clairement : après ouverture, le destinataire a pu garder une copie.

### 87, 176, 177. Amis et vitrine
**Ce qu'un ami voit : uniquement les fiches marquées « Amis », et rien d'autre.** Il n'a jamais accès à la bibliothèque, pas même à la liste des autres fiches.

- [ ] Trois niveaux par fiche : **Privée** (par défaut), **Amis** ou certains amis, **Lien**.
- [ ] Les fiches choisies sont copiées et chiffrées pour ces amis-là, dans l'espace de partage. Seules leurs clés les ouvrent.
- [ ] Pourquoi pas une simple invitation GitHub : sur un dépôt personnel, un invité peut toujours modifier, et la lecture seule n'existe pas.
- [ ] **Ajouter un ami** : lien d'invitation ou QR, ou suggestion parmi les comptes suivis sur GitHub. Rien n'est échangé sans l'accord des deux. Trois mots à comparer une fois, pour être sûr que c'est la bonne personne.
- [ ] **Voir ce que voit cet ami** avant de publier. Contrôle des données personnelles à chaque partage.
- [ ] Copier chez soi une fiche d'un ami, avec son origine et ses mises à jour proposées. Retirer un ami coupe la suite, pas ce qu'il a déjà copié.
- [ ] **Corrections** : à chaque partage, choisir **lecture seule** ou **corrections acceptées**. La proposition arrive à part, s'affiche en couleur, et n'entre dans la fiche qu'après un oui. Traitée comme un contenu venu d'ailleurs.
- [ ] **Demander une fiche** : un ami décrit ce qu'il cherche. L'app ne lui répond jamais « elle existe » : la demande arrive, et le propriétaire choisit.
- [ ] Une fiche du coffre ne peut pas être partagée. Une fiche d'un lieu sensible demande une confirmation : sa copie sera en ligne.
- **Prêt quand** : avec deux comptes d'essai, l'ami lit les fiches choisies, et une recherche dans tout ce qu'il peut télécharger ne révèle ni titre, ni nombre, ni étiquette des autres.

### 86, 178. Bibliothèque commune
- [ ] Un lieu de plus, avec sa propre clé partagée entre ses membres, où chacun lit et modifie : sur GitHub, ou sur le serveur de l'un d'eux. Passer de la sienne à la commune en un clic, chercher dans les deux.
- [ ] Qui a modifié quoi, sur chaque fiche. Les conflits sont déjà gérés. Retirer un membre change la clé pour la suite.
- [ ] **Liste en direct** : cases cochées visibles tout de suite chez les autres avec un serveur Babel ; quelques secondes d'attente par GitHub.
- [ ] **Connexion** : le jeton actuel ne permet pas de modifier un dépôt où l'on est seulement invité. Sur GitHub, il faut une application « Babel », où l'on se connecte avec un code court. Cela remplacera aussi la création du jeton à la main, l'étape la plus pénible de l'installation. À créer par l'utilisateur sur son compte, essayé d'abord avec `babel-test`.

### 91. Mode invité
- [ ] Choisir ce qui reste visible, puis montrer l'app. Lecture seule, réglages fermés, sortie par empreinte ou Windows Hello.
- [ ] Les rayons cachés n'apparaissent ni dans la recherche, ni dans les compteurs, ni dans la Grande Tour.

### 88, 182. Découvrir et démarrer
- [ ] **Bibliothèque d'exemple** à visiter avant de créer la sienne, sans compte ni réseau. Celle inventée au lot 1, moins de 500 Ko.
- [ ] **Paquets de démarrage** à cocher à la création : jeux, impression 3D, cuisine, études, maison, développement. Fiches courtes et neutres, retirables d'un coup.

### 89. Langues
- [ ] Anglais d'abord, puis espagnol, allemand, italien et portugais. Une seule langue chargée à la fois. Les fiches ne sont pas traduites : c'est l'idée 112.
- [ ] Les textes de sécurité sont relus par quelqu'un qui parle la langue avant publication.

### 174. Babel dans un navigateur
Une **option coupée par défaut**, pour lire depuis un ordinateur sans rien installer. Lecture seule. Le téléphone doit rester allumé et connecté. Seulement par son serveur, sur le réseau local ou Tailscale, jamais ouvert à Internet.

Se connecter à GitHub ne suffit pas : il faut la clé. Et une page envoyée par un serveur piraté ne peut pas prouver elle-même qu'elle est honnête. Toute la protection part donc de là : **la clé n'entre jamais dans le navigateur.**

- [ ] **Approbation par le téléphone** : le navigateur affiche un QR, le téléphone le lit, montre l'ordinateur et les rayons demandés, puis attend l'empreinte.
- [ ] **Une fiche à la fois** : le serveur donne le contenu chiffré, le téléphone n'envoie que de quoi ouvrir **cette** fiche, chiffré pour ce navigateur. La liste des titres vient aussi du téléphone, limitée aux rayons choisis. Le serveur fait passer sans pouvoir lire. La clé du lieu reste sur le téléphone.
- [ ] **Limites d'une session** : rayons choisis, nombre de fiches par minute plafonné, nouvelle approbation au-delà. Aucun export, ni accès aux réglages, aux appareils ou aux clés.
- [ ] **Le coffre et les lieux sensibles n'y sont jamais visibles**, pas même leur existence.
- [ ] **Expiration** : 15 minutes sans activité, 4 heures au plus. Déconnexion visible, coupure à distance, onglet fermé égale session finie. Rien d'écrit sur l'ordinateur.
- [ ] **Écoute du réseau** : connexion chiffrée obligatoire, session liée au navigateur approuvé, inutilisable si elle est copiée ailleurs.
- [ ] **Page contrôlée de l'extérieur** : signée à la fabrication, comparée par le téléphone à chaque connexion, et par l'extension de l'idée 5 sur ses propres PC. Différence : refus et alerte. Sans l'extension, une page modifiée pour ce seul navigateur peut échapper au contrôle, d'où les limites ci-dessus.
- [ ] La page ne charge rien d'extérieur et refuse tout script non prévu.
- [ ] **Dire la vérité à l'écran** : un ordinateur infecté peut lire ce qui s'affiche. Conseiller de n'ouvrir que le nécessaire, et proposer de lire plutôt sur le téléphone.
- [ ] Journal des sessions : quand, d'où, quelles fiches.
- **Prêt quand** : G24 à G27 passent, et une relecture de sécurité dédiée n'a plus de remarque. Sinon, l'option n'est pas publiée.

### 173. Télé, manette et télécommande
- [ ] Interface à grands caractères, tout au pavé directionnel : manette et télécommande. Pour suivre une recette ou une procédure, regarder photos et vidéos.
- [ ] Version télé de l'app Android, sans clavier obligatoire : jumelage par QR, en lecture seule, coffre exclu.
- [ ] On choisit les **lieux** que cette télé peut ouvrir. Masquer un rayon n'est qu'un réglage d'affichage, et l'app le dit.

### 172. Montre
- [ ] Petite app à part pour Wear OS : listes à cocher, étapes, minuteurs, note rapide à la voix si la montre le permet. Elle ne reçoit du téléphone que ce qu'on a choisi, jamais les clés.

---

## Lot 13 : la tour vivante (1.0)

### 46. Décor animé
- [ ] Nuages, étoiles, feu, mer, lanternes, et un détail propre à chaque style : engrenages du Carillon, enseignes du Néon, sable du Sablier.
- [ ] Peu d'images par seconde, comme un vrai pixel art. Arrêt quand la fenêtre est cachée, et si Windows ou Android demande moins d'animations. Réglage pour couper.
- [ ] **Mode économe** : animations et sons coupés sur batterie faible, et à la demande.
- **Prêt quand** : moins de 2 % du processeur en moyenne sur le PC, et aucun effet visible sur la fluidité du téléphone.

### 47. Météo et saisons
- [ ] Temps : **Dégagé**, **Au choix** (pluie, neige, brouillard, orage), ou **Temps réel**. Saisons par la date, avec quelques jours de fête.
- [ ] Temps réel par Open-Meteo : sans clé, moins de 10 000 demandes par jour, usage non commercial, source citée. Coupé par défaut. La ville est choisie à la main, arrondie, et reste sur l'appareil.

### 49. Compagnon
- [ ] Au choix : chat, chouette, renard, petit robot, dragon, bibliothécaire, ou personne. Nom libre, couleurs par le système de chromas existant, accessoires. Pour le bibliothécaire : peau, coiffure et tenue.
- [ ] Il se promène, dort la nuit, s'abrite sous la pluie, réagit à une fiche ajoutée. Il ne couvre jamais un texte ni un bouton, et ne réclame rien.
- [ ] Planche des personnages à montrer et valider avant l'intégration.

### 197. Grande Tour : la bibliothèque dans l'ordre du temps
Une vue à part. Chaque fiche ajoutée y est une salle, de la plus ancienne en bas à la plus récente au sommet. La tour de l'accueil ne change pas.

- [ ] **Hauteur** : 5 mètres par fiche. Les 49 fiches actuelles font 245 m, 100 fiches atteignent 500 m, 200 fiches 1 000 m.
- [ ] **Salles** : les 50 décors existants, choisis par le sujet de la fiche. Survol : titre et date. Clic : la fiche. Fiche archivée : lumière éteinte.
- [ ] **Paliers sculptés dans la tour**, pas des badges collés dessus : corniche gravée à 100, 250, 500, 1 000, 2 000, 5 000 et 10 000 m. L'architecture change à chaque palier.
- [ ] **Le ciel suit la hauteur** : mer et arbres, oiseaux, nuages vers 500 m, air clair, avions vers 10 000 m, puis étoiles et espace vers 100 km.
- [ ] **Clins d'œil** : une plaque à 330 m, la hauteur de la tour Eiffel ; un alpiniste à 8 849 m, l'Everest ; un étage 13 sans numéro ; une salle hexagonale pour Borges ; un livre qui tombe ; un ouvrier qui parle une langue différente à chaque visite. Le compagnon peut y être caché.
- [ ] **Se déplacer** : molette, doigt, frise des mois sur le côté, boutons bas et sommet. Animation d'un étage qui se pose à l'ajout d'une fiche.
- [ ] **Image à garder** : exporter la tour entière, avec ou sans les titres. Aussi à n'importe quelle date, ou en vidéo de sa croissance (197). **Rien n'est stocké** : tout se redessine depuis la date des fiches.
- [ ] Seuls les étages visibles sont dessinés : 10 000 fiches restent fluides. `ajoute_le` donne l'ordre ; deux fiches du même jour sont départagées par leur première publication.
- [ ] Commencer par une maquette de trois paliers dans un seul style, à valider. Les autres styles ensuite.
- **Prêt quand** : 10 000 fiches fictives défilent sans saccade sur le téléphone, et l'ordre est exact sur les vraies fiches.

### 193. Jardin
- [ ] Au pied de la Grande Tour, il pousse avec les fiches ajoutées. Dessiné à partir des dates, rien à stocker. Il ne fane jamais : pas de reproche.

### 18. Carte des liens
- [ ] Fiches reliées par « Voir aussi », les liens des guides et, au choix, les étiquettes. Partir d'une fiche et montrer ses voisines, plutôt que tout d'un coup. Une liste équivalente au clavier.

### 191. Interface accordée à la tour
- [ ] Couleurs de l'interface tirées de la tour et du chroma, en option. Lisibilité vérifiée pour les 61 combinaisons, en clair et en sombre.

### 93. Dessiner ses salles et chromas
- [ ] Éditeur pixel par pixel : palettes existantes, symétrie, calques, annuler, aperçu aux quatre heures. Partir d'une salle existante. Rangé dans la bibliothèque, donc synchronisé.

### 94, 189, 195. Visiter la tour, son musée et ses passages
- [ ] Entrer dans une salle : livres, tableaux et objets cliquables mènent aux fiches. Quelques objets réagissent.
- [ ] **Musée** : une salle où exposer ses plus belles pièces, modèles 3D, photos, projets. Cartel, éclairage, ordre au choix.
- [ ] **Passages secrets** : une porte cachée entre deux salles dont les fiches sont liées, d'après 18.
- [ ] Rien n'est chargé tant qu'on n'entre pas, et tout est libéré à la sortie.

### 95. Sons d'ambiance
- [ ] Coupés par défaut. Mélange au choix : pluie, feu, vent, mer, pages, horloge. Volume par son, ou accord automatique avec la météo et l'heure.
- [ ] Sons libres de droits, moins de 1 Mo en tout, téléchargés seulement si on les active. Silence quand la fenêtre est cachée.

### 98, 192. Fond d'écran et veille
- [ ] **Fond d'écran**, Windows et Android : tour, chroma, compagnon et cadrage au choix. **Fixe**, ou **dynamique** selon l'heure, la saison et la météo.
- [ ] Sur Windows, l'image change quelques fois par jour par une tâche planifiée : aucun programme ne reste ouvert. Sur Android, un fond qui ne se redessine qu'au changement.
- [ ] Écran par écran sur PC. L'ancien fond est gardé et remis en un clic. Si un autre logiciel gère le fond d'écran, le dire et ne pas se battre avec lui.
- [ ] **Veille**, en option : la tour, l'heure et la météo en plein écran dans l'app après un temps choisi. Presque immobile, déplacée légèrement pour ne pas marquer l'écran. Aucun titre de fiche.

### 196. Curseur et icônes en pixel art
- [ ] En option, avec les icônes actuelles à côté pour comparer. Planche à valider avant l'intégration.

### 99. Écran de chargement
- [ ] La tour se construit seulement si l'attente dépasse 400 ms, au rythme réel du chargement. Aucune durée minimale : dès que c'est prêt, l'accueil s'affiche.

---

## Lot 14 : le bibliothécaire (1.1)

### 50. Poser une question à sa bibliothèque
- [ ] Réglage en trois écrans, jamais imposé, refaisable à tout moment :

| Mode | Ce qu'il faut | Où vont les fiches |
|---|---|---|
| **Désactivé**, par défaut | Rien | Nulle part |
| **Extraits seulement** | Rien. Montre les passages utiles, sans rédiger | Nulle part |
| **Ollama** | Une adresse, sur ce PC ou un serveur à soi | Chez soi |
| **Service en ligne** | Sa propre clé, rangée comme le jeton GitHub | Chez ce service, avec un avertissement et le choix des rayons autorisés |

- [ ] **Personnalité** : neutre, bibliothécaire, ou le compagnon choisi en 49, avec son nom et sa façon de parler. Texte modifiable. Elle change le ton, pas l'exactitude.
- [ ] Chaque réponse cite ses fiches, cliquables. Rien trouvé : il le dit, et propose de créer la fiche.
- [ ] La recherche de passages est commune à tous les modes, et reprend 12 et 13.
- [ ] Il lit et répond, il ne modifie rien. Un README venu d'un autre dépôt est traité comme du texte, jamais comme une consigne.
- [ ] Mesurer d'abord la vitesse sur le serveur maison avec deux ou trois modèles, avant de dessiner l'écran.
- **Prêt quand** : sur 30 questions écrites d'avance, la bonne fiche est citée au moins 27 fois, aucune fiche n'est inventée, et l'app marche à l'identique une fois l'IA désactivée.

### 100, 200. Remplir et améliorer une fiche
- [ ] **Proposer** : résumé, étiquettes déjà utilisées de préférence, rayon, fiches liées.
- [ ] **Relire**, seulement à la demande : le compagnon regarde une fiche ou un rayon, repère le flou, l'incomplet et le périmé, et propose quoi ajouter.
- [ ] Chaque proposition s'accepte ou se refuse, rien n'est publié seul. Mêmes modes et mêmes limites que 50. Sans IA, seuls les champs vides et les fiches anciennes sont signalés, dans la page Santé (183). Jamais sur une fiche du coffre.

### 112. Traduire
- [ ] Au choix, jamais par défaut. Une fiche ou un README étranger, original gardé à côté. Mêmes modes et mêmes limites que 50 ; sans IA réglée, ouvrir la page dans le navigateur.

---

## Lot 15 : tout vérifier (1.2)

Demandé le 31 décembre 2026. Reste le dernier lot, même si d'autres s'ajoutent avant. Dans cet ordre : le design et le confort, puis l'essai complet, puis la sécurité. Changer un écran après l'avoir vérifié obligerait à tout recommencer. Aucune nouvelle fonction ici. Il ne remplace pas les essais de chaque lot : il vérifie que l'ensemble tient, une fois tout réuni.

### 203. Design et confort
But : une app belle, nette et agréable, où l'on ne cherche jamais comment faire.

- [ ] **Chaque écran regardé**, sur PC et sur téléphone, en sombre et en clair, vide, rempli et en erreur. Captures réunies côte à côte : ce qui ne va pas ensemble se voit tout de suite.
- [ ] **Cohérence** : mêmes espacements, tailles de texte, boutons, icônes, mots et animations partout. Ce qui se répète est réuni.
- [ ] **Trop de choses ?** Quatorze lots ajoutent beaucoup de boutons. Compter ce que chaque écran montre, garder l'essentiel, ranger ou retirer le reste. Ce qui est peu utilisé ne se voit que si on le cherche.
- [ ] **Gestes du quotidien chronométrés** : ajouter, retrouver, modifier, cocher, partager, ouvrir hors ligne. Compter les clics, supprimer ceux qui ne servent à rien.
- [ ] **Confort** : contraste, zones faciles à toucher d'une main, texte lisible longtemps, clavier complet sur PC, aucun saut de la page pendant qu'elle charge, réponse visible à chaque action.
- [ ] **Mots** : simples, courts, et une erreur dit toujours quoi faire. Premier démarrage compris sans aide.
- [ ] **Décor** : tours, salles et icônes de la même main, en pixel art net à toutes les tailles. Il ne gêne jamais la lecture.
- [ ] **Vraies personnes** : quelques-unes, dont une qui ne connaît pas Babel, font une liste d'actions sans explication. Noter où elles hésitent.
- [ ] Les changements visibles sont montrés en images, avant et après, et **validés avant d'être intégrés**. Budgets de sobriété tenus.
- **Prêt quand** : une personne nouvelle réussit les gestes du quotidien sans aide, aucun écran ne détonne, et chaque proposition validée est en place.

### 204. Essai complet
- [ ] **Liste de tout ce que fait l'app**, tirée de cette feuille de route et de chaque page. Chaque ligne essayée sur Windows et sur Android, avec son résultat. Une case cochée ici sans essai qui le prouve est rouverte.
- [ ] Chaque type de lieu, et chaque migration de l'un à l'autre. Hors ligne, réseau lent, lieu plein, app coupée au milieu.
- [ ] Bibliothèque vide, ordinaire, et de 10 000 fiches. Compte neuf d'une autre personne, sur un PC et un téléphone qui n'ont jamais eu Babel.
- [ ] Mise à jour depuis la 0.5 et depuis chaque version qui a changé le format, sans rien perdre.
- [ ] Clavier seul, lecteur d'écran, grands textes, petit écran, clair et sombre, chaque langue.
- [ ] Budgets de sobriété, sur une journée entière d'usage. Tests G1 à G30 rejoués.
- [ ] Perte totale : à partir d'une copie et de la phrase de secours seulement, retrouver toute la bibliothèque.
- [ ] Chaque défaut trouvé reçoit un test avant d'être corrigé. Documentation et captures relues avec l'app finale.
- **Prêt quand** : chaque ligne passe sur les deux appareils, et aucun défaut connu ne perd ou n'expose de données.

### 205. Analyse de sécurité approfondie
- [ ] Reprendre « [Ce qui est protégé, et ce qui ne l'est pas](#ce-qui-est-protégé-et-ce-qui-ne-lest-pas) » ligne par ligne : qui attaque, par où, et la preuve que la protection tient.
- [ ] **Chiffrement** : clés, phrase de secours, retrait d'un appareil, retour en arrière. Relu contre la description publique du format, avec des vecteurs d'essai indépendants.
- [ ] **Ce qui entre** : fiches, README, fichiers joints, archives, imports, adresses `babel://`, QR, NFC, extension, amis. Entrées au hasard en grand nombre sur chaque lecteur de fichiers.
- [ ] **Ce qui parle au réseau** : serveur, réseau local, Tailscale, lecture dans un navigateur, mises à jour. Essais d'intrusion sur une installation faite pour cela, jamais sur la vraie archive.
- [ ] **Ce qui reste sur l'appareil** : disque, mémoire, presse-papiers, journaux, copies de Windows et d'Android, captures d'écran.
- [ ] **Vie privée** : tout ce que GitHub, le serveur, un ami ou un service en ligne peut apprendre, même sans lire le contenu : noms, tailles, dates.
- [ ] **Fabrication** : bibliothèques, clés de signature, automatismes et réglages du dépôt, historique relu pour les secrets, fichiers publiés comparés au code.
- [ ] **Regard extérieur** : l'analyse est faite par une session neuve, qui n'a pas écrit le code. Une adresse pour signaler une faille en privé. Audit par des personnes du métier : utile, à décider selon son coût.
- [ ] Rapport : chaque faille avec sa gravité, sa preuve et sa correction. Puis nouvel essai complet des parties modifiées.
- **Prêt quand** : aucune faille grave ou importante ouverte, chacune a son test, et ce qui n'est pas protégé est écrit clairement pour l'utilisateur.

---

## Tests ajoutés

| N° | Dès le lot | Test | Résultat attendu |
|---|---|---|---|
| G1 | 2 | Conversion vers l'archive chiffrée, puis export en clair | Contenu identique, fiche par fiche |
| G2 | 2 | App plus ancienne ouverte sur la nouvelle archive | Demande la mise à jour, n'écrit rien |
| G3 | 2, puis 13 | 10 000 fiches : ouverture, recherche, Grande Tour | Budgets tenus |
| G4 | 2 | Maille compacte de 20 modèles variés | Mêmes triangles, sinon fichier d'origine gardé |
| G5 | 1 | Mise à jour coupée, abîmée ou mal signée | Refusée, app actuelle intacte |
| G6 | 3 | File hors ligne, app fermée pendant l'envoi | Aucun doublon, aucune perte |
| G7 | 7 | Liste cochée sur deux appareils | Fusion exacte |
| G8 | 8, 9 et 13 | Chaque base en ligne coupée, lente ou changée | Message clair, saisie à la main possible |
| G9 | 1 | Toutes les options coupées | Aucune demande réseau en dehors des lieux choisis, des dépôts cités par les fiches et de la vérification de mise à jour |
| G10 | 2 | Compte neuf d'une autre personne | Bibliothèque créée, aucune trace de la première |
| G11 | 1 | Budgets de sobriété, sur la vraie app, à chaque version | Tenus, sinon pas de publication |
| G12 | 2 | Textes d'essai cherchés dans chaque lieu, le cache, les journaux et les échanges réseau | Introuvables |
| G13 | 2 | Archive rouverte avec l'outil `age`, et avec la phrase de secours sur un appareil neuf | Contenu identique |
| G14 | 12 | Ami : tout ce que son compte peut télécharger | Seules les fiches choisies, aucune trace des autres |
| G15 | 4 et 12 | Lien expiré, ami retiré, téléphone déclaré perdu | Plus aucun accès à la suite |
| G16 | 4 | GitHub coupé : ouvrir une copie, l'exporter en clair, la remettre en ligne | Fiches lisibles et empreintes identiques |
| G17 | 2 | Sous-rayons sur 6 niveaux, rayon déplacé | Aucun lien cassé |
| G18 | 8 | Tag NFC inconnu, copié ou abîmé | Rien ne se lance |
| G19 | 3 | Deux lieux, l'un éteint | Aucune trace de ses fiches ; de retour, tout revient |
| G20 | 3 | Fiche déplacée d'un lieu à l'autre, coupure à chaque étape | Jamais perdue, jamais en double |
| G21 | 3 | Serveur : appareil non jumelé, code réutilisé, faux serveur, adresse publique | Refusés |
| G22 | 2 | Même fiche écrite en même temps par deux appareils | Rien d'écrasé, les deux versions montrées |
| G23 | 2 et 3 | Fichiers d'essai chiffrés, ouverts par Windows, Android, le serveur et l'outil | Résultat identique partout |
| G24 | 12 | Navigateur : serveur modifié qui envoie une page piégée | Aucune clé obtenue ; refus et alerte si la page diffère ; au pire, seules les fiches ouvertes pendant la session sont exposées |
| G25 | 12 | Navigateur : échanges écoutés, session copiée sur un autre ordinateur, vieille session rejouée | Rien de lisible, accès refusé |
| G26 | 12 | Navigateur : demande du coffre, d'un rayon non choisi, ou de fiches à la chaîne | Refus, nouvelle approbation demandée |
| G27 | 12 | Navigateur fermé, puis disque et mémoire du navigateur fouillés | Aucune fiche ni session retrouvée sur le disque |
| G28 | 4 et 7 | Mode voyage et effacement automatique, puis fouille de l'appareil et des copies faites ensuite | Rien de retrouvé |
| G29 | 1 | Journal technique relu après une semaine d'usage d'essai | Ni texte, ni titre, ni clé, ni jeton |
| G30 | 3 | Migration entre chaque paire de lieux, coupée au milieu, lieu d'arrivée plein | Reprise sans perte ni doublon, départ intact jusqu'à l'accord |

## Mis de côté

Non retenus pour l'instant : scanner de documents, dictée, recherches enregistrées, fiche au hasard, journal d'impression détaillé, ouverture dans le logiciel de découpe, tour cliquable de l'accueil, import des favoris, ajout par mail, citations, decks Yu-Gi-Oh!, lancer un logiciel depuis sa fiche, sauvegarde de configurations en un clic, état du serveur, page sur un téléphone de bureau, envoi à la télé, succès, rétrospective, diaporama, lecture à voix haute, fiches proches, recherche par couleur, habitudes, animaux, peintures, fiche d'urgence, tableau d'inspirations, recherche Windows, historique du presse-papiers, plan du réseau, commandes par machine, tableau de bord Home Assistant, tuile Android, commentaires, carte-image, signature, fiche pour un proche, rapport mensuel, décor par rayon, lettres du compagnon, compagnon à la voix.

La copie de secours automatique est devenue l'idée 92.
