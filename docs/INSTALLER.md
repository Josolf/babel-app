# Installer Babel

Il faut un compte GitHub gratuit : c'est là que les fiches sont rangées, dans un dépôt privé qui t'appartient.

## Sur Windows

1. Télécharger [Babel-Setup.exe](../../../releases/latest/download/Babel-Setup.exe) et l'ouvrir. L'app n'est pas signée : si Windows la bloque, choisir **Informations complémentaires**, puis **Exécuter quand même**.
2. Relier l'app à GitHub :
   - **GitHub CLI est déjà connecté sur ce PC** : cliquer sur **Continuer avec cette session**. C'est fini, passer à l'étape 3.
   - **Sinon**, [créer le dépôt privé](https://github.com/new?name=babel&visibility=private) `babel` avec un README, puis suivre [Créer le jeton](#créer-le-jeton).
3. Au premier lancement, l'app propose **Créer mon Babel**. La bibliothèque est prête, et vide.

![L'écran de connexion](images/connexion.webp)

## Sur Android

Il faut Android 10 ou plus récent. Le plus simple est de créer sa bibliothèque sur le PC d'abord.

1. Dans le navigateur du téléphone, télécharger [Babel.apk](../../../releases/latest/download/Babel.apk) et l'ouvrir. Android demande d'autoriser ce navigateur à installer des applications.
2. Ouvrir Babel, puis suivre [Créer le jeton](#créer-le-jeton).

**Un Samsung refuse l'installation ?** C'est son Bloqueur automatique. Le couper dans **Paramètres**, **Sécurité et confidentialité**, installer Babel, puis **le remettre aussitôt**.

## Créer le jeton

Le jeton est une clé réservée à cet appareil. Il remplace le mot de passe et se supprime à tout moment.

1. Dans Babel, choisir **Ouvrir la page des jetons**. GitHub remplit déjà le nom, la durée et les permissions.
2. **Repository access** : **Only select repositories**, puis cocher `babel`. Ajouter les autres dépôts privés cités par des fiches, si on veut lire leur guide dans l'app.
3. **Permissions** : la ligne **Contents** doit être en **Read and write**.
4. **Generate token**, copier, coller dans Babel, puis **Se connecter**.

GitHub ne montre le jeton qu'une fois. Inutile de le noter : en cas de perte, il suffit d'en créer un autre.

## Mettre à jour

Installer la nouvelle version par-dessus l'ancienne. La connexion et les réglages restent.

## Appareil perdu ou vendu

Depuis n'importe où, supprimer son jeton dans la [liste des jetons](https://github.com/settings/personal-access-tokens). L'app perd aussitôt son accès, et les fiches restent sur GitHub.

Un problème ? Voir [Dépannage](DEPANNAGE.md).
