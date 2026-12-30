# Développer Babel

## Ce que contient le dépôt

```text
babel-app/
├── noyau/        règles communes, en TypeScript : lire, contrôler, chercher, indexer
├── app/
│   ├── src/          interface, en React
│   ├── src-tauri/    programme Windows, en Rust (Tauri 2)
│   ├── android/      app Android, en Kotlin, autour de la même interface
│   ├── decor/        dessin des tours et des salles
│   └── tests/        essais de l'interface, de la vraie app et du téléphone
├── exemple/      bibliothèque inventée, pour la démonstration et les essais
├── tests/        essais des règles communes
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
| Interface | `npm test` dans `app` |
| Programme Windows | `cargo test` dans `app/src-tauri` |
| Vraie app, vrai GitHub, vrai téléphone | Voir [Mesures](MESURES.md#refaire-les-essais) |

Après une modification de `exemple/`, lancer `npm run index`.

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
2. Dans `app`, lancer `npm run livrer`. L'installateur et l'APK arrivent dans `app/dist-livraison`.
3. Décrire la version dans [Versions](VERSIONS.md) : nouveautés et défauts connus. Ce texte devient celui de la Release.
4. Essayer les deux fichiers, puis les mettre en ligne avec `npm run livrer -- --publier`.

L'APK demande le JDK 17, le SDK Android 34 et une clé de signature, gardée dans le dossier `.babel` du compte Windows. Cette clé n'entre jamais dans le dépôt. Il faut en garder une copie ailleurs : sans elle, une mise à jour ne s'installe plus par-dessus l'ancienne version.
