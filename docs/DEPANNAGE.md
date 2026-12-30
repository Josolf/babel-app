# Dépannage

| Problème | Solution |
|---|---|
| « l'index n'est pas à jour » à l'envoi depuis le PC | Lancer `npm run index`, puis envoyer les fichiers modifiés. Sur github.com, l'index se recalcule tout seul |
| Une fiche ajoutée sur GitHub n'apparaît pas | L'accueil de l'app dit quelle page contient une erreur. Le dossier doit être en minuscules sans accent, et l'en-tête complet |
| Windows bloque l'installateur | L'app n'est pas signée : **Informations complémentaires**, puis **Exécuter quand même** |
| Android refuse l'APK | Autoriser l'installation depuis le navigateur. Sur un Samsung, couper le Bloqueur automatique le temps de l'installation : voir [Installer Babel](INSTALLER.md#sur-android) |
| Le téléphone ne peut pas publier | Son jeton est en lecture seule : en créer un en **Read and write**, avec la même procédure |
| « image introuvable » | Le nom dans le guide doit être celui du fichier, majuscules comprises |
| « l'en-tête est illisible » | Un texte avec « : » suivi d'une espace doit être entre guillemets |
| « au-delà de 5 Mo » | Le fichier va dans une Release : l'app s'en charge avec **Ajouter un fichier** |
| Un secret est signalé | Le retirer. S'il a déjà été envoyé, le révoquer chez le service concerné : l'historique le garde |
| `npm run ...` ne marche pas | Installer Node.js 22.18 ou plus (`winget install OpenJS.NodeJS.LTS`), puis `npm install` |
