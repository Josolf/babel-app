# Développer Babel

## Ce que contient le dépôt

```text
babel-app/
├── noyau/        règles communes, en TypeScript : lire, contrôler, chercher, indexer
├── moteur/       archive chiffrée, en Rust : le même code pour Windows, Android et la ligne de commande
├── cli/          outil en ligne de commande
├── app/
│   ├── src/          interface, en React
│   ├── src-tauri/    programme Windows, en Rust (Tauri 2)
│   ├── android/      app Android, en Kotlin, autour de la même interface. `moteur/` y relie le moteur
│   ├── decor/        dessin des tours et des salles
│   └── tests/        essais de l'interface, de la vraie app et du téléphone
├── exemple/      bibliothèque inventée, pour la démonstration et les essais
├── tests/        essais des règles communes, et contenus piégés
├── outils/       contrôle des bibliothèques utilisées, lecteur d'archive indépendant
└── docs/
```

**Aucune vraie fiche ici.** Les bibliothèques vivent dans d'autres dépôts, un par personne. Tests, exemples et captures se font avec `exemple/`.

## Démarrer

Il faut [Node.js](https://nodejs.org) 22.18 ou plus, et [Rust](https://rustup.rs) pour le programme Windows.

```powershell
npm install
cd app
npm run dev
```

L'interface s'ouvre sur <http://localhost:1430> avec la bibliothèque d'exemple. Tout se passe en mémoire : rien ne part sur GitHub. Ajouter `?telephone` à l'adresse montre la version téléphone. Pour le vrai programme : `npm run tauri dev`.

## Essayer

| Quoi | Commande |
|---|---|
| Secrets et bibliothèque d'exemple | `npm run verifier` |
| Règles communes | `npm test` |
| Interface, contenus piégés compris | `npm test` dans `app` |
| Programme Windows | `cargo test` dans `app/src-tauri` |
| Archive chiffrée | `cargo test --features export` dans `moteur`. Avec le dossier de l'outil [age](https://github.com/FiloSottile/age/releases) dans `BABEL_AGE`, les objets sont aussi rouverts par lui et par `outils/lire-archive.mjs` |
| Ligne de commande | `cargo test` dans `cli`. Ses messages viennent de `noyau/textes/` : `node outils/messages-cli.mjs` les recopie |
| Vraie app, vrai GitHub, vrai téléphone | Voir [Mesures](MESURES.md#refaire-les-essais) |

Après une modification de `exemple/`, lancer `npm run index`.

Les textes de l'app sont tous dans `noyau/textes/`, un fichier par langue. Un essai refuse une phrase écrite ailleurs.

`node outils/bibliotheques.mjs` compare les bibliothèques utilisées aux failles connues. GitHub le lance chaque lundi et ouvre un ticket s'il trouve quelque chose.

## Gérer les fiches sans l'app

`npm run outil` fabrique `dist/babel.mjs`, un seul fichier sans rien à installer. Le copier dans le dossier de sa bibliothèque, puis :

```powershell
node babel.mjs nouveau logiciels "7-Zip" --winget 7zip.7zip --resume "Ouvrir et créer des archives."
node babel.mjs index
node babel.mjs verifier
```

Sans argument, il liste ses commandes. Il sait aussi chercher les liens morts, et les données personnelles d'un fichier avant de le ranger.

## Sortir une version

1. Changer `version` dans `app/src-tauri/tauri.conf.json`. Les deux apps la reprennent.
2. Dans `app`, lancer `npm run livrer`. L'installateur, l'APK, la ligne de commande et `latest.json`, que lisent les apps installées, arrivent dans `app/dist-livraison`.
3. Décrire la version dans [Versions](VERSIONS.md) : nouveautés et défauts connus. Ce texte devient celui de la Release.
4. Essayer les deux fichiers, puis les mettre en ligne avec `npm run livrer -- --publier`.

L'APK demande le JDK 17, le SDK Android 34, le NDK r30 et deux cibles de Rust. Gradle construit le moteur tout seul, avec le NDK le plus récent du SDK ou celui de `ANDROID_NDK_HOME`.

```powershell
rustup target add aarch64-linux-android armv7-linux-androideabi
```

Il faut aussi deux clés de signature, gardées dans le dossier `.babel` du compte Windows : celle de l'APK, et `maj.key` pour les mises à jour Windows (`npx tauri signer generate`). Elles n'entrent jamais dans le dépôt. **Il faut en garder une copie ailleurs** : sans elles, les apps déjà installées refusent les versions suivantes. Quelqu'un qui publie sa propre version de Babel met sa clé publique et son adresse dans `tauri.conf.json`, `Maj.kt` et `build.gradle.kts`.
