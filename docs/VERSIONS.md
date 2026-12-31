# Versions

Chaque version publiée, même imparfaite, avec ce qu'elle apporte et ses défauts connus. Une correction donne une nouvelle version, à installer par-dessus : la connexion et les réglages restent.

## 0.5.0

31 décembre 2026.

**Nouveau**

- **Mise à jour depuis l'app**, sur Windows et Android. Un point sur Réglages la signale, avec ses nouveautés. Rien ne s'installe sans un clic, et un fichier abîmé ou mal signé est refusé.
- **Contrôle des fichiers joints** : avant de publier, l'app dit si une photo, un PDF, un document ou une archive contient une position GPS, un nom ou un mot de passe. Pour une image, elle peut retirer ces informations sans toucher aux pixels.
- **Accès à GitHub** : Réglages dit ce que l'accès actuel permet, recommande un jeton limité, et prévient 14 jours avant sa fin.
- **Journal technique**, dans Réglages, pour comprendre une panne. Il ne contient ni texte, ni titre, ni jeton, et n'est jamais envoyé tout seul.
- Les parcours sont des fiches comme les autres, rangées dans Procédures. L'accueil n'a plus de bouton à part.
- Un brouillon n'est plus perdu si l'on quitte la page aussitôt après avoir écrit.

**Corrigé**

- Une adresse d'image ou de lien mal écrite dans un guide pouvait faire tomber la page.
- Un README piégé pouvait désigner une image d'un autre site.
- Le moteur web de Windows contactait Microsoft de lui-même.

**À savoir**

- **Depuis la 0.4.0, cette version s'installe encore à la main**, par-dessus l'ancienne. Les suivantes arriveront par l'app.
- Les fiches ne sont pas encore chiffrées : ne rien y mettre de sensible. C'est le prochain chantier.
- L'app Windows n'est pas signée auprès de Microsoft : l'avertissement à la première installation reste.
- Sur Android, chaque mise à jour demande une confirmation, et Google Play Protect peut ajouter sa question.
- Le contrôle ne lit pas dans les archives protégées, 7z ou RAR : il le dit. Il peut manquer une information rangée d'une façon inhabituelle.
- Sur Android, toujours pas de partage ni de copie de secours.

## 0.4.0

30 décembre 2026. Première version publique.

**Ce qu'elle fait**

- Lire, chercher, ajouter et modifier ses fiches sur Windows et Android.
- Galeries d'images, modèles 3D, README des projets GitHub, parcours à cocher.
- Sur Windows : installer des logiciels avec winget, partager une fiche en PDF, ZIP ou lien public, faire une copie de secours.
- Quinze tours, avec leurs couleurs et l'heure du décor.

**À savoir**

- Les fiches ne sont pas encore chiffrées. Elles sont dans un dépôt GitHub privé : ne rien y mettre de sensible.
- L'app Windows n'est pas signée. Windows affiche un avertissement à l'installation.
- L'installateur Windows n'a pas encore été essayé du début à la fin. L'app qu'il contient, si.
- Pas de mise à jour automatique : installer la nouvelle version par-dessus.
- Sur Android, pas de partage ni de copie de secours.
