# Format des fiches et des parcours

## Une fiche

Un dossier par entrée : `<categorie>/<identifiant>/`.

```text
logiciels/7-zip/
├── README.md      informations et guide
├── images/        captures, dans l'ordre d'affichage
└── fichiers/      facultatif, 5 Mo au plus par fichier
```

L'identifiant est le nom du dossier : minuscules, sans accent, mots séparés par des tirets, unique dans tout le dépôt.

`README.md` commence par un en-tête entre deux lignes `---` :

```yaml
---
titre: Veilleuse
resume: Jouer au PC depuis le canapé, la manette reliée à la télé.
etiquettes: [jeu, android]
etat: actif
source:
  type: github
  depot: camille/veilleuse
partage: prive
licence: MIT
ajoute_le: 2026-12-29
verifie_le: 2026-12-29
voir_aussi: [steam]
---
```

| Champ | Obligatoire | Valeur |
|---|---|---|
| `titre` | oui | Le nom affiché |
| `resume` | oui | Une phrase, 200 caractères au plus |
| `source` | oui | Voir plus bas |
| `etiquettes` | non | Liste libre |
| `etat` | non | `actif` (par défaut), `en-pause` ou `archive` |
| `partage` | non | `prive` (par défaut) ou `partageable` |
| `licence` | non | Celle de l'outil |
| `ajoute_le`, `verifie_le` | non | Date `AAAA-MM-JJ` |
| `voir_aussi` | non | Identifiants d'autres fiches |
| `salle` | non | Décor montré tant que la fiche n'a pas d'image. Sans ce champ, l'app le choisit d'après les étiquettes et le titre. Noms dans `noyau/salles.ts` |

Une fiche porte la mention « à compléter » s'il lui manque son texte. Dans `procedures`, `logiciels`, `mes-outils`, `modeles-3d`, `configurations` et `scripts`, il lui faut aussi une capture, sauf si elle affiche le README d'un dépôt.

Si un texte contient « : » suivi d'une espace, l'entourer de guillemets.

## Les sources

```yaml
source: { type: github, depot: proprietaire/nom, copie_secours: true }  # copie_secours est facultatif
source: { type: winget, id: 7zip.7zip, lien: "https://www.7-zip.org" }  # lien est facultatif
source: { type: winget, id: Git.Git, depot: git/git }                    # depot aussi : son README sert de guide
source: { type: lien, url: "https://exemple.fr/outil" }                  # depot est facultatif ici aussi
source: { type: aucune }                                                # tout est écrit dans la fiche
source: { type: fichiers }                                              # tout est dans fichiers/
source:                                                                 # avec de gros fichiers
  type: fichiers
  fichiers:
    - nom: outil.zip
      release: outil-v1
      taille: 25000000
      sha256: 64 caractères
```

L'app remplit elle-même la partie `fichiers` quand on ajoute un gros fichier.

## Les images

- Formats : WebP, PNG, JPEG ou GIF. L'app réduit et numérote toute seule.
- `00-couverture.webp` sert de bannière et de vignette. Sans elle, la vignette montre le décor de la fiche (champ `salle`).
- Les autres s'affichent dans l'ordre de leur nom : `01-accueil.webp`, `02-reglages.webp`...
- Dans le guide : `![Ce que montre l'image](images/01-accueil.webp)`. Ce texte devient la légende de la galerie.

## Les liens

Un guide peut mener vers le web (`https://`), vers un fichier de la fiche, ou vers une autre fiche (`../../logiciels/git/README.md`). Tout autre chemin est refusé.

## Outil qui a son propre dépôt GitHub

Le guide et les captures viennent du README de ce dépôt. L'app l'affiche dans la fiche, avec ses images, toujours dans sa dernière version : il n'y a rien à recopier. Le texte sous l'en-tête est facultatif et sert aux notes personnelles.

## Fiche complète ou à compléter

Une fiche est complète quand elle a un vrai guide (120 caractères au moins, hors titres), une capture autre que la couverture et, si sa source est `fichiers`, au moins un fichier. Une fiche qui pointe vers un dépôt GitHub (source `github`, ou champ `depot`) est toujours complète.

## Fiche écrite directement sur GitHub

Créer `<categorie>/<identifiant>/README.md` sur github.com suffit. L'app compare le dépôt au catalogue à chaque ouverture : une fiche ajoutée, modifiée ou supprimée à la main s'affiche tout de suite, et GitHub recalcule l'index dans la minute. Si l'en-tête contient une erreur, l'accueil de l'app dit laquelle.

## Ajouter une catégorie

Babel propose ces rayons : `procedures`, `tutoriels`, `logiciels`, `sites`, `mes-outils`, `modeles-3d`, `listes`, `notes`, `ressources`, `configurations` et `scripts`. Ce sont des idées, pas une limite.

Une catégorie (un rayon, dans l'app) est un dossier à la racine du dépôt. Trois façons d'en créer une :

- dans l'app : **Ajouter**, puis **Catégorie**, puis **Nouvelle catégorie…** ;
- sur github.com, dans le dépôt des fiches : créer `jeux-video/ma-fiche/README.md` ;
- en ligne de commande, avec l'[outil](DEVELOPPER.md#gérer-les-fiches-sans-lapp) : `npm run nouveau -- jeux-video "Ma fiche"`.

Elle apparaît partout toute seule : accueil, menu, recherche, formulaire et index. Le nom du dossier s'écrit en minuscules sans accent, avec des tirets. Pour lui donner un vrai nom et une description, les écrire dans `categories.yaml`, à la racine (l'app s'en charge) :

```yaml
jeux-video:
  nom: Jeux vidéo
  phrase: Mes jeux et leurs réglages
```

Une catégorie sans fiche et absente de ce fichier disparaît. Les noms `app`, `docs`, `images`, `noyau`, `tests`, `parcours`, `modeles-de-fiche` et `node_modules` sont pris.

## Un parcours

Un fichier par parcours : `parcours/<identifiant>.md`.

```yaml
---
titre: PC neuf
resume: Tout réinstaller, dans l'ordre.
etiquettes: [windows, installation]
etapes:
  - titre: L'essentiel
    fiches: [7-zip, bitwarden]
  - titre: Le développement
    fiches: [git, vs-code]
---
```

Dans l'app, un parcours est une fiche comme les autres : une carte du rayon Procédures, trouvée par la recherche et par ses étiquettes, facultatives.

`npm run index` en tire un fichier `parcours/<identifiant>.winget.json`, qui installe d'un coup tous les logiciels winget du parcours :

```powershell
winget import -i pc-neuf.winget.json --accept-package-agreements --accept-source-agreements
```
