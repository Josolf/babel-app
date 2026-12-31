# L'archive chiffrée

Le format des bibliothèques de Babel depuis la version 0.6. Cette page suffit pour écrire un autre lecteur : [outils/lire-archive.mjs](../outils/lire-archive.mjs) en est un, sans une ligne du moteur de Babel. Rien n'est inventé côté chiffrement : tout objet s'ouvre avec l'outil officiel [age](https://github.com/FiloSottile/age) (1.3 ou plus récent pour les clés d'appareils), puis [zstd](https://github.com/facebook/zstd).

- [Ce que voit GitHub](#ce-que-voit-github)
- [Les fichiers](#les-fichiers)
- [Lire toute l'archive, pas à pas](#lire-toute-larchive-pas-à-pas)
- [Un objet](#un-objet) · [Les clés](#les-clés) · [Les noms](#les-noms) · [La tête](#la-tête) · [Une fiche](#une-fiche) · [Les gros fichiers](#les-gros-fichiers) · [Les modèles 3D](#les-modèles-3d)
- [Écrire](#écrire) · [Ajouter ou retirer un appareil](#ajouter-ou-retirer-un-appareil)
- [Ouvrir à la main, sans Babel](#ouvrir-à-la-main-sans-babel)

## Ce que voit GitHub

Que c'est une archive Babel, son identifiant tiré au hasard, le nombre d'objets, leur taille arrondie, le nombre d'appareils et les dates de publication. Jamais un titre, un nom de fichier, un rayon ou un nom d'appareil. Chaque publication s'appelle « Babel ».

## Les fichiers

| Chemin | Contenu |
|---|---|
| `catalogue.json` | En clair : `{"version":2,"archive":"<16 chiffres hexadécimaux>"}`. Une app 0.5 ou plus ancienne lit ce numéro, demande sa mise à jour et n'écrit rien |
| `README.md` | En clair : comment ouvrir la bibliothèque |
| `tete.age` | Le point d'entrée. Tout le reste se trouve à partir d'elle |
| `cles/phrase.age` | La clé de secours, fermée par les huit mots |
| `cles/secours.age` | Le trousseau, fermé par la clé de secours |
| `cles/<appareil>.age` | Le trousseau, fermé par la clé de cet appareil |
| `objets/ab/<38 hexadécimaux>.age` | Une fiche, une image, un fichier, un catalogue. Les deux premiers caractères du nom font le dossier |
| `jumelage/<16 hexadécimaux>.age` | Une demande d'ajout d'appareil, effacée dès qu'elle est acceptée |

Sur GitHub, les gros fichiers sont dans des Releases `objets-1`, `objets-2`… sous le nom `<40 hexadécimaux>.age`. Dans un dossier ordinaire, ils sont dans `objets/` comme les autres.

## Lire toute l'archive, pas à pas

1. Lire `catalogue.json`. S'arrêter si `version` dépasse 2.
2. Ouvrir `cles/phrase.age` avec les huit mots : une ligne `AGE-SECRET-KEY-PQ-1…`.
3. Ouvrir `cles/secours.age` avec cette clé : [le trousseau](#les-clés).
4. Ouvrir `tete.age` avec une clé du trousseau.
5. Lire les objets qu'elle cite : les catalogues, `divers`, puis les segments. [Rejouer le journal](#la-tête).
6. Pour chaque fiche du catalogue, calculer [le nom de son objet](#les-noms), l'ouvrir, puis ouvrir ses images et ses fichiers.

## Un objet

`contenu → zstd → remplissage → age`.

- **age**, format binaire, un seul destinataire de type `scrypt` (« phrase de passe »), facteur 1. La phrase est une clé du trousseau : 264 bits tirés au hasard, écrits en base 64. Le facteur est au minimum parce qu'il n'y a rien à deviner.
- **Remplissage** : la partie compressée est suivie d'un bloc que zstd saute (`0x184D2A50`, longueur sur 4 octets, zéros). La taille totale suit la règle « Padmé » : 256 octets au moins, puis `n` arrondi vers le haut au multiple de `2^(E−S)`, où `E = ⌊log2 n⌋` et `S = ⌊log2 E⌋ + 1`. La taille réelle d'une photo n'est donc pas visible. Si le bloc à ajouter fait moins de 8 octets, on arrondit `n + 8`.
- Le contenu ouvert ne dépasse pas 256 Mio. Au-delà, un lecteur doit refuser.

## Les clés

Le **trousseau** est un petit texte :

```text
# Babel 2 : trousseau d'une archive. Voir docs/ARCHIVE.md. A garder secret.
archive 0123456789abcdef
cle <44 caractères, base 64 pour adresses>
cle <…>
```

La première ligne `cle` est la période 0. Chaque retrait d'appareil ajoute une ligne : les nouveaux objets utilisent la dernière. Pour ouvrir un objet, essayer de la dernière à la première.

Les fichiers de `cles/` sont du texte (« armure » d'age). Celui d'un appareil et `secours.age` sont fermés pour une clé publique `age1pq1…`, résistante aux ordinateurs quantiques. Un appareil garde sa clé privée dans le coffre du système : Gestionnaire d'identification de Windows, Keystore d'Android.

**Les huit mots** sont tirés parmi les 2 048 de [mots-fr.txt](../moteur/src/mots-fr.txt), soit 88 bits. Écrits en minuscules, sans accents, séparés par une espace, ils sont la phrase de passe de `cles/phrase.age`, facteur 16. À la saisie, quatre lettres suffisent à reconnaître un mot.

## Les noms

`HMAC` est HMAC-SHA256, `clé` les 44 caractères ASCII d'une période, `␀` un octet nul. On garde les 20 premiers octets, en hexadécimal.

```text
noms            = HMAC(clé, "babel/2/noms")
objet courant   = HMAC(noms, "contenu␀" + contenu ouvert)
objet de fiche  = HMAC(noms, "fiche␀" + id + "␀" + jeton)
gros fichier    = tiré au hasard
```

Un lecteur vérifie qu'un objet courant porte bien le nom de son contenu, et qu'une fiche porte l'`id` et le `jeton` demandés. Un objet remplacé par un autre est ainsi refusé.

Un **jeton** désigne une version d'une fiche : 8 caractères de base 64 pour adresses, suivis de `~n` si la clé de la période `n > 0` l'a écrite. Sans `~`, c'est la période 0.

## La tête

Du JSON.

| Champ | Contenu |
|---|---|
| `version`, `archive` | 2, et le même identifiant que `catalogue.json` |
| `numero` | Augmente de un à chaque publication. Un numéro plus petit que celui déjà vu : le lieu a été ramené en arrière, il faut prévenir |
| `date`, `appareil` | Secondes depuis 1970, et l'appareil qui a publié |
| `catalogues` | Un objet par grand rayon : `{"jeux":"<nom>"}` |
| `divers` | Un objet, ou `null` |
| `appareils` | Un objet : `[{"id","nom","cle","ajoute","secours"}]` |
| `segments` | Des objets de changements, du plus ancien au plus récent : chacun est une liste JSON |
| `journal` | Les derniers changements, à la suite des segments |

**Un catalogue** est rangé par colonnes, ce qui le divise par deux une fois compressé : `{"id":[…],"rayon":[…],"jeton":[…],"date":[…],"infos":{"titre":[…],"resume":[…]}}`. La ligne `n` de chaque colonne décrit la fiche `n`. `null` dans `infos` : la fiche n'a pas cette information.

Une adresse vide ou qui commence par `-` est la fin d'une adresse tirée du titre : `""` pour `velo` et le titre « Vélo », `"-2"` pour `velo-2`. L'adresse d'un titre : minuscules ; `à â ä á ã → a`, `ç → c`, `é è ê ë → e`, `î ï í → i`, `ñ → n`, `ô ö ó õ → o`, `ù û ü ú → u`, `ÿ → y`, `œ → oe`, `æ → ae` ; tout le reste devient un tiret, un seul à la suite ; pas de tiret au début ; coupée à 60 caractères, puis sans tiret à la fin.

**`divers`** : `{"corbeille":[{"carte":{…},"date":…}],"rayons":{"jeux/mods":{"nom":…}},"petits":{"reglages/historique":{"versions":20,"jours":30}}}`.

**Un changement** a un champ `o`. Les rejouer dans l'ordre redonne le même état partout.

| `o` | Effet |
|---|---|
| `fiche` | `c` : la carte `{id, rayon, jeton, date, infos}` remplace celle du même `id` |
| `retirer` | La fiche `id` va dans la corbeille, à la date `d`, sous son jeton |
| `oublier` | Le jeton `j` quitte la corbeille |
| `rayon` | `v` décrit le rayon `r`. `null` : l'oublier |
| `petit` | `v` est la petite donnée `k`. `null` : l'oublier |

Après 16 changements, ils deviennent un segment. Après 12 segments, tout est fondu dans les catalogues.

## Une fiche

```json
{ "id": "velo", "jeton": "Ab3_x9Qz", "date": 1798704000, "appareil": "0a1b2c3d", "texte": "---\ntitre: …", "infos": { "titre": "…" },
  "pieces": [{ "nom": "images/01-vue.avif", "taille": 40210, "objet": "<40 hexadécimaux>" }],
  "avant": [{ "jeton": "…", "date": 1798700000, "appareil": "…" }] }
```

- `texte` est la page complète, au [format des fiches](FORMAT.md). `infos` en est l'extrait pour les listes et la recherche.
- `pieces` : le nom commence par `images/`, `fichiers/` ou `secours/`. `taille` est celle du fichier d'origine.
- `avant` : les versions précédentes, de la plus récente à la plus ancienne. Chacune est une fiche complète dans son propre objet. Une version trop ancienne peut avoir été effacée.
- Rayon : 12 niveaux au plus, 300 caractères. Identifiant : minuscules sans accent, chiffres et tirets, 80 caractères.

## Les gros fichiers

Au-delà de 1 Mio. La pièce porte `"gros": {"cle": "…", "adresse": "…"}` : une clé propre à ce fichier, du même type que celles du trousseau, et de quoi le retrouver vite sur GitHub (facultatif). Il est chiffré avec age sans compression, suivi de zéros jusqu'à la taille arrondie : couper à `taille`. age découpe en blocs de 64 Kio vérifiés un par un, donc une vidéo se lit sans tout recevoir.

## Les modèles 3D

Une pièce marquée `"maille": true` est un STL binaire rangé sans ses répétitions, retraduit au bit près. La description est en tête de [maille.rs](../moteur/src/maille.rs) : `MAILLE1\n`, l'en-tête de 80 octets, trois nombres de 4 octets (triangles, sommets, normales), un octet qui dit si des attributs suivent, puis :

1. les `x` de tous les sommets, les `y`, les `z`, puis de même pour les normales ;
2. pour chaque triangle, le numéro du premier sommet, puis du deuxième, du troisième, et de la normale ;
3. les attributs, 2 octets par triangle.

Chaque suite de nombres est écrite octet par octet : tous les premiers octets, puis tous les deuxièmes… Un numéro est écrit `prochain − numéro`, où `prochain` est le premier numéro encore jamais vu dans l'ordre du fichier, triangle par triangle, sommet 1, 2, 3 : zéro veut dire « nouveau », et `prochain` augmente alors de un. Sommets et normales ont chacun leur compte.

## Écrire

1. Déposer les nouveaux objets. Ils ne changent rien tant qu'aucune tête ne les cite.
2. Publier en une fois la nouvelle `tete.age`, seulement si l'ancienne est toujours celle qu'on a lue. Sur GitHub : arbre, commit, puis avance de `main` sans forcer.
3. Refusé ? Relire la tête, rejouer ses changements par-dessus, recommencer. Si la même fiche a changé entre-temps, ne rien écrire et montrer les deux versions.

Une coupure à n'importe quel moment laisse donc l'ancienne archive entière. Les objets devenus inutiles sont effacés plus tard, au bout d'une heure au moins.

L'ancien contenu reste dans l'historique de git, chiffré, jusqu'à **Alléger l'historique de GitHub**.

## Ajouter ou retirer un appareil

**Ajouter.** L'appareil déjà connecté montre un code de 16 caractères (`0-9A-Z` sans `I L O U`, 80 bits), valable cinq minutes. Le nouveau crée sa clé et dépose `jumelage/<nom>.age`, fermé par ce code comme un objet : `{"id","nom","cle"}`. Le nom est `HMAC(code, "babel/2/jumelage")`, 8 octets. Les deux écrans montrent quatre chiffres : `HMAC(code, id + "␀" + cle)`, 4 premiers octets lus en petit-boutiste, modulo 10 000. S'ils sont identiques et que la personne accepte, l'appareil connecté dépose `cles/<id>.age`.

**Retirer.** Une nouvelle clé est ajoutée au trousseau, refermé pour les appareils restants et la clé de secours. L'appareil retiré garde ce qu'il avait déjà pu lire, et ne lit plus rien de ce qui est écrit ensuite. **Tout rechiffrer** réécrit aussi le passé.

## Ouvrir à la main, sans Babel

Le lecteur de démonstration fait tout : `node outils/lire-archive.mjs <dossier de l'archive>` avec Node 24 et `age`. Il demande les huit mots, puis liste les fiches ; avec un identifiant, il affiche la page.

Un seul objet, avec les outils officiels et une clé du trousseau :

```powershell
age --decrypt objets/ab/cdef….age | zstd --decompress
```
