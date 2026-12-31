# Installer Babel

Il faut un compte GitHub gratuit : c'est là que les fiches sont rangées, chiffrées, dans un dépôt privé qui t'appartient.

## Sur Windows

1. Télécharger [Babel-Setup.exe](../../../releases/latest/download/Babel-Setup.exe) et l'ouvrir. L'app n'est pas signée : si Windows la bloque, choisir **Informations complémentaires**, puis **Exécuter quand même**.
2. Relier l'app à GitHub :
   - **Le plus sûr** : [créer le dépôt privé](https://github.com/new?name=babel&visibility=private) `babel` avec un README, puis suivre [Créer le jeton](#créer-le-jeton). Cet accès n'ouvre que la bibliothèque.
   - **Le plus rapide**, si GitHub CLI est déjà connecté sur ce PC : cliquer sur **Continuer avec cette session**. Cet accès ouvre tout le compte GitHub.
3. Au premier lancement, l'app propose **Créer mon Babel** et montre **huit mots**. Les recopier sur papier, puis en retaper trois. La bibliothèque est prête, et vide.

**Garder ce papier à l'abri.** Si tous les appareils sont perdus, ces huit mots sont la seule façon de rouvrir la bibliothèque. Personne ne peut les redonner.

![L'écran de connexion](images/connexion.webp)

## Sur Android

Il faut Android 10 ou plus récent. Le plus simple est de créer sa bibliothèque sur le PC d'abord.

1. Dans le navigateur du téléphone, télécharger [Babel.apk](../../../releases/latest/download/Babel.apk) et l'ouvrir. Android demande d'autoriser ce navigateur à installer des applications.
2. Ouvrir Babel, puis suivre [Créer le jeton](#créer-le-jeton).
3. Lui donner la clé : sur le PC, **Réglages**, **Appareils**, **Ajouter un appareil**. Sur le téléphone, **Photographier le QR**. Les deux écrans montrent quatre chiffres : s'ils sont identiques, **Accepter** sur le PC.

Sans autre appareil sous la main, les huit mots marchent aussi.

**Un Samsung refuse l'installation ?** C'est son Bloqueur automatique. Le couper dans **Paramètres**, **Sécurité et confidentialité**, installer Babel, puis **le remettre aussitôt**.

## Créer le jeton

Le jeton est une clé réservée à cet appareil. Il remplace le mot de passe et se supprime à tout moment.

1. Dans Babel, choisir **Ouvrir la page des jetons**. GitHub remplit déjà le nom, la durée et les permissions.
2. **Repository access** : **Only select repositories**, puis cocher `babel`. Ajouter les autres dépôts privés cités par des fiches, si on veut lire leur guide dans l'app.
3. **Permissions** : la ligne **Contents** doit être en **Read and write**.
4. **Generate token**, copier, coller dans Babel, puis **Se connecter**.

GitHub ne montre le jeton qu'une fois. Inutile de le noter : en cas de perte, il suffit d'en créer un autre.

## Mettre à jour

À partir de la version 0.5.0, un point apparaît à côté de **Réglages** quand une nouvelle version existe. Ouvrir **Réglages**, lire les nouveautés, puis **Mettre à jour**. La connexion, les réglages et les brouillons restent.

- **Windows** : l'app se ferme et se rouvre à jour.
- **Android** : la première fois, Android demande d'autoriser Babel à installer ses mises à jour. Il demande ensuite de confirmer, à chaque version. Google Play Protect peut ajouter sa propre question.

Rien ne s'installe sans un clic, et la vérification quotidienne se coupe au même endroit. Une mise à jour abîmée ou qui ne vient pas de Babel est refusée.

**Depuis la version 0.4.0**, installer une dernière fois à la main : télécharger la nouvelle version et l'ouvrir, par-dessus l'ancienne.

## Chiffrer une bibliothèque d'avant

Une bibliothèque créée avant la version 0.6 est en clair. Depuis le PC :

1. Mettre à jour Babel sur tous ses appareils.
2. **Réglages**, **Passer à l'archive chiffrée**, puis suivre les étapes. L'app crée un nouveau dépôt privé, montre les huit mots, recopie, puis compare chaque fiche et chaque image.
3. Relier chaque autre appareil au nouveau dépôt, puis lui donner la clé [avec le QR](#sur-android).

L'ancien dépôt n'est jamais modifié. Le garder au moins un mois. Les fiches y restent lisibles tant qu'il existe : le supprimer sur GitHub quand tout va bien.

## Protéger son compte GitHub

Une bibliothèque chiffrée reste illisible pour qui entre dans ce compte, mais il pourrait l'effacer. Dix minutes suffisent, une seule fois.

1. **Un mot de passe qui ne sert qu'à GitHub**, long, gardé dans un gestionnaire de mots de passe.
2. **La double authentification.** Sur GitHub, ouvrir [Password and authentication](https://github.com/settings/security), puis **Enable two-factor authentication**. Choisir une application de codes ou une clé d'accès (**passkey**) plutôt que les SMS, qui peuvent être détournés.
3. **Les codes de secours.** GitHub les donne à la fin : ils servent si le téléphone est perdu ou cassé. Les imprimer, ou les garder dans le gestionnaire de mots de passe. **Pas dans Babel** : sur un appareil neuf, il faut le compte pour ouvrir Babel.
4. **Un second moyen d'entrer**, par exemple une clé d'accès sur un autre appareil. Sans aucun moyen de secours, GitHub ne rend pas l'accès.
5. **Faire le ménage** : regarder les [appareils connectés](https://github.com/settings/sessions) et les [applications autorisées](https://github.com/settings/applications), retirer ce qu'on ne reconnaît pas.

Dans Babel, préférer un [jeton limité](#créer-le-jeton) à la session de GitHub CLI : volé, il n'atteint que la bibliothèque chiffrée, pas tout le compte. **Réglages**, **Accès à GitHub** dit ce que l'accès actuel permet, et prévient 14 jours avant la fin du jeton.

## Appareil perdu ou vendu

1. Sur un autre appareil : **Réglages**, **Appareils**, **Retirer**. Il ne pourra rien lire de ce qui sera écrit ensuite. **Tout rechiffrer** change aussi la clé du passé.
2. Depuis n'importe où, supprimer son jeton dans la [liste des jetons](https://github.com/settings/personal-access-tokens). L'app perd aussitôt son accès.

Ce qu'il avait déjà lu peut y rester. **Tous les appareils perdus ?** Installer Babel sur un neuf, puis l'ouvrir avec les huit mots.

## La ligne de commande

[babel-cli.exe](../../../releases/latest/download/babel-cli.exe) est un seul fichier, sans installation. Pour l'appeler `babel`, le renommer et le ranger dans un dossier du `PATH`. Il se sert de GitHub CLI, ou d'un jeton dans `BABEL_JETON`.

```powershell
babel ouvrir camille/babel
babel chercher vélo
babel lire reparer-le-velo
babel ajouter --rayon notes --titre "Une idée" --resume "En une phrase." --texte idee.md
babel exporter D:\Sauvegardes
```

**Sans GitHub ni Babel**, avec une copie de l'archive et les huit mots :

```powershell
babel --copie D:\Copies\babel exporter D:\Lisible
```

`babel` seul liste les commandes. L'outil compte comme un appareil : il se retire de la même façon.

Un problème ? Voir [Dépannage](DEPANNAGE.md).
