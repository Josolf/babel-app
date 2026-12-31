# Babel

**Une bibliothèque personnelle pour tout ce qu'on veut garder et retrouver.** Une app Windows et une app Android, et des fiches chiffrées, rangées dans un dépôt GitHub privé qui n'appartient qu'à toi.

![L'accueil de Babel : une tour en pixel art et les rayons de la bibliothèque](docs/images/accueil.webp)

La façon de remettre un PC en état, un logiciel à ne pas oublier, un objet à réimprimer, un tuto, un site, une idée : chaque chose a sa fiche, avec du texte et, selon les cas, des images, des fichiers ou un lien.

| | Télécharger | |
|---|---|---|
| **Windows** | [Babel-Setup.exe](../../releases/latest/download/Babel-Setup.exe) | 4 Mo |
| **Android** 10 ou plus | [Babel.apk](../../releases/latest/download/Babel.apk) | 6 Mo |
| **Ligne de commande**, facultatif | [babel-cli.exe](../../releases/latest/download/babel-cli.exe) | 4 Mo |

Ensuite : [installer Babel et créer sa bibliothèque](docs/INSTALLER.md), en une dizaine de minutes.

## Où sont les fiches

Pas ici. Ce dépôt ne contient que l'app.

| Dépôt | Contenu | Qui le voit |
|---|---|---|
| `babel-app`, celui-ci | Le code, les téléchargements, une bibliothèque d'exemple inventée | Tout le monde |
| `babel`, sur **ton** compte | Tes fiches, tes images, tes fichiers, chiffrés | Toi seul. Même GitHub n'y lit rien |

Le second se crée au premier lancement. Installer Babel ne donne donc accès aux fiches de personne d'autre.

## Ce que fait l'app

**Retrouver.** Une recherche immédiate, sans accent et avec des fautes. Des rayons et leurs sous-rayons, des étiquettes, et des **parcours** qui enchaînent des fiches dans l'ordre, à cocher.

**Voir.** Une galerie d'images, un guide pas à pas, les modèles 3D à faire tourner. Une fiche liée à un projet GitHub affiche son README et sa dernière version, sans rien recopier.

![Une fiche de modèle 3D, avec ses images et ses fichiers](docs/images/fiche.webp)

**Ajouter et modifier.** Coller une adresse GitHub ou une capture, choisir un logiciel installé, joindre des fichiers ou écrire. Le brouillon se garde tout seul. Si la même fiche a changé ailleurs, l'app montre les deux versions et n'écrase rien. Les versions précédentes et les fiches supprimées se retrouvent pendant 30 jours.

**Installer.** Sur PC, les logiciels d'une fiche ou d'un parcours s'installent en un clic avec winget.

![Un parcours : ce qui est déjà installé est coché](docs/images/parcours.webp)

**Partager.** Une fiche devient un PDF ou un ZIP lisible par n'importe qui, sans compte. Un lien public est possible aussi, après confirmation : il copie cette fiche, et elle seule, dans un dépôt à part.

**À son goût.** Quinze tours avec leurs couleurs, un décor qui suit l'heure, cinquante salles, thème sombre ou clair. [Voir les tours](docs/images/tours.webp).

### Sur le téléphone

Lire, chercher, ajouter et modifier les mêmes fiches. Ce qui est publié d'un côté apparaît de l'autre. Un appareil s'ajoute avec un QR, et se retire d'un clic. Installer des logiciels, partager et faire une copie de secours restent sur le PC.

![L'accueil, une fiche et sa modification sur un téléphone](docs/images/telephone.webp)

## Légère

| | Version 0.6.0 |
|---|---|
| Ouverture | Environ une demi-seconde, une fois les fiches en cache |
| Recherche | Environ 20 ms |
| Au repos | Presque rien : 0,1 % d'un cœur de processeur, et aucun échange sur le réseau |
| Mémoire sur Windows | Environ 100 Mo, presque tout pour le moteur web de Windows |
| Avec 10 000 fiches | 379 Ko à recevoir la première fois, 7 Ko ensuite |

Au démarrage, elle ne charge que la liste des fiches. Un fichier ne se télécharge que si on clique dessus.

## Vie privée

- **Aucun compte Babel, aucun serveur, aucune statistique.** L'app parle à GitHub, et à winget sur le PC.
- **La clé d'accès reste sur l'appareil**, dans le Gestionnaire d'identification de Windows, ou chiffrée sur Android. Elle peut être limitée au seul dépôt des fiches.
- **Un contrôle avant chaque publication** bloque les jetons, clés et mots de passe qu'il reconnaît, et signale les données personnelles. Il regarde aussi dans les fichiers joints : position GPS d'une photo, auteur d'un PDF, contenu d'une archive.
- **Les mises à jour se font depuis l'app**, seulement après un clic, et seulement si elles sont signées par Babel. La recherche d'une nouvelle version, une fois par jour, se coupe.
- **Tout est chiffré avant de partir.** GitHub ne reçoit ni titre, ni texte, ni image, ni nom de fichier. Seuls tes appareils ont la clé, et **huit mots** notés sur papier la remplacent si tu les perds tous. Personne d'autre ne peut la redonner.
- **Rien d'enfermé.** Le chiffrement est [age](https://github.com/FiloSottile/age), un format public. L'archive est [décrite en entier](docs/ARCHIVE.md), et **Exporter en clair** redonne des dossiers et des pages ordinaires.

Ce que cela ne protège pas : un appareil déverrouillé dans d'autres mains, ou infecté. Le chiffrement n'a pas encore été relu par quelqu'un d'extérieur. Une bibliothèque créée avant la version 0.6 reste en clair jusqu'à sa [conversion](docs/INSTALLER.md#chiffrer-une-bibliothèque-davant).

![Ajouter un appareil : un QR et un code, valables cinq minutes](docs/images/appareils.webp)

## La suite

La prochaine étape permettra de ranger tout ou partie de la bibliothèque ailleurs que sur GitHub : un PC, un serveur chez soi ou un téléphone. Cela n'existe pas encore. Le détail est dans la [feuille de route](docs/FEUILLE-DE-ROUTE.md).

## Documentation

- [Installer Babel](docs/INSTALLER.md), sur Windows et Android
- [Versions](docs/VERSIONS.md) : nouveautés et défauts connus
- [Dépannage](docs/DEPANNAGE.md)
- [Format de l'archive chiffrée](docs/ARCHIVE.md), pour la lire sans Babel
- [Format des fiches](docs/FORMAT.md), pour les écrire à la main ou s'en servir ailleurs
- [Développer Babel](docs/DEVELOPPER.md) : le code, les essais, les versions
- [Mesures](docs/MESURES.md) et [feuille de route](docs/FEUILLE-DE-ROUTE.md)

## Licence

[MIT](LICENSE) : chacun peut utiliser, modifier et redistribuer ce code, sans garantie. Les polices [Alegreya Sans](docs/licences/alegreya-sans.txt) et [Pixelify Sans](docs/licences/pixelify-sans.txt) sont sous licence SIL OFL 1.1.

Fait avec Rust, Tauri 2, React et Kotlin. Le nom vient de « La Bibliothèque de Babel », de Jorge Luis Borges.
