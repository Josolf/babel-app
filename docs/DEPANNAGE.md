# Dépannage

| Problème | Solution |
|---|---|
| « l'index n'est pas à jour » à l'envoi depuis le PC | Lancer `npm run index`, puis envoyer les fichiers modifiés. Sur github.com, l'index se recalcule tout seul |
| Une fiche ajoutée sur GitHub n'apparaît pas | L'accueil de l'app dit quelle page contient une erreur. Le dossier doit être en minuscules sans accent, et l'en-tête complet |
| Windows bloque l'installateur | L'app n'est pas signée : **Informations complémentaires**, puis **Exécuter quand même** |
| Android refuse l'APK | Autoriser l'installation depuis le navigateur. Sur un Samsung, couper le Bloqueur automatique le temps de l'installation : voir [Installer Babel](INSTALLER.md#sur-android) |
| « Le fichier reçu n'est pas une mise à jour signée de Babel » | Le téléchargement a été abîmé ou modifié. Réessayer ; si cela continue, télécharger la version depuis la [page officielle](https://github.com/Josolf/babel-app/releases/latest) |
| Android bloque la mise à jour | Autoriser Babel dans la page qui s'ouvre, puis répondre à la fenêtre d'Android et à celle de Google Play Protect. Sur un Samsung, le Bloqueur automatique l'empêche aussi |
| Le bouton **Publier** reste gris après l'ajout d'un fichier | Lire ce que le fichier révèle sous **Fichiers**, retirer ces informations ou cocher la case |
| L'app se comporte mal | **Réglages**, **Journal technique** : le lire, puis le copier dans un ticket. Il ne contient ni texte ni titre |
| Le téléphone ne peut pas publier | Son jeton est en lecture seule : en créer un en **Read and write**, avec la même procédure |
| « image introuvable » | Le nom dans le guide doit être celui du fichier, majuscules comprises |
| « l'en-tête est illisible » | Un texte avec « : » suivi d'une espace doit être entre guillemets |
| « au-delà de 5 Mo » | Le fichier va dans une Release : l'app s'en charge avec **Ajouter un fichier** |
| Un secret est signalé | Le retirer. S'il a déjà été envoyé, le révoquer chez le service concerné : l'historique le garde |
| `npm run ...` ne marche pas | Installer Node.js 22.18 ou plus (`winget install OpenJS.NodeJS.LTS`), puis `npm install` |
| « Ces mots n'ouvrent pas cette bibliothèque » | Vérifier l'ordre des huit mots, et que l'app est reliée au bon dépôt. Accents et majuscules ne comptent pas |
| Les quatre chiffres sont différents | Refuser, puis recommencer avec un nouveau code. Si cela se répète, quelqu'un d'autre a peut-être accès au dépôt |
| « La bibliothèque présentée par GitHub est plus ancienne » | Quelqu'un l'a remise en arrière. N'accepter que si c'était voulu, par exemple après avoir restauré une copie |
| L'app demande la mise à jour et n'ouvre rien | La bibliothèque a été écrite par une version plus récente de Babel : mettre à jour cet appareil |
| « Alléger l'historique » est refusé | Une règle du dépôt GitHub l'interdit. La suspendre dans les réglages du dépôt, alléger, puis la remettre |
