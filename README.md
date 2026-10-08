# LDT+ Discord Bot

Bot Discord moderne basé sur Node.js 24 et discord.js v14 avec des commandes slash.

## Fonctionnalités

- /webldt
- /status
- /actus
- /ldtmod
- /embed
- /twitch
- /kinecticpartner

## Installation

1. Assurez-vous d’avoir Node.js 24 installé.
2. Installez les dépendances :
   ```bash
   npm install
   ```
3. Copiez le fichier d’environnement :
   ```bash
   copy .env.example .env
   ```
4. Remplacez les valeurs dans .env avec votre token Discord, l’ID de votre application, et l’ID du serveur de test (`GUILD_ID`).

## Déploiement des commandes slash

```bash
npm run deploy
```

## Lancement du bot

```bash
npm start
```

Après la connexion du bot, le panneau local de création d’embeds est disponible sur `http://127.0.0.1:3000`. Il permet de choisir un salon, prévisualiser le message et envoyer des embeds avec champs, mentions et boutons URL. Pour un hébergement, configurez `PANEL_HOST=0.0.0.0`, `PANEL_PORT` avec le port attribué par l’hébergeur et `PANEL_PASSWORD` avec un mot de passe fort. N’exposez le panneau qu’au travers d’une URL HTTPS ; le port brut ne chiffre pas les identifiants.

## Panneau HTTPS sur Render (bot conservé sur Katabump)

Le fichier `render.yaml` crée un service web gratuit séparé qui utilise l’API REST Discord. Il n’ouvre pas de seconde connexion Gateway : le bot reste connecté sur Katabump. Render fournit une URL HTTPS en `onrender.com`, mais son instance gratuite se met en veille après 15 minutes sans requête ; la première visite après la veille peut prendre jusqu’à environ une minute.

1. Poussez le projet sur un dépôt GitHub privé. Le fichier `.gitignore` exclut `.env` : ne publiez jamais le token Discord.
2. Sur [Render](https://dashboard.render.com/), choisissez **New > Blueprint** et connectez le dépôt. Render détectera `render.yaml`.
3. Lorsqu’il le demande, renseignez `DISCORD_TOKEN`, `GUILD_ID` et `PANEL_PASSWORD` dans les variables Render. Choisissez un mot de passe fort d’au moins 16 caractères. Ne mettez aucun de ces secrets dans le code ou dans GitHub.
4. Déployez le service et ouvrez son URL `https://…onrender.com`. Le navigateur demandera l’authentification HTTP : nom d’utilisateur `ldt`, mot de passe `PANEL_PASSWORD`.

Le bot doit être présent sur le serveur Discord choisi et avoir la permission de voir les salons, d’envoyer des messages et d’intégrer des liens. Le service Render utilise `GUILD_ID` pour limiter la liste des salons à ce serveur.

## Notes

- Les réponses sont éphemeres.
- `/ldtmod` partage le Wiki LDT Modding.
- `/embed` permet au staff de composer un embed et de l’envoyer dans le salon choisi. Les champs sont séparés par des retours à la ligne et utilisent le format `Nom | Valeur | inline` (`inline` accepte `true`, `false`, `oui` ou `non`). Jusqu’à cinq boutons URL peuvent être ajoutés.
- Chaque embed affiche un footer et un timestamp.
- `GUILD_ID` doit être un vrai snowflake Discord, pas une chaîne de remplacement.
- `GatewayIntentBits.GuildMembers` est un intent privilégié : activez « Server Members Intent » dans le portail développeur Discord pour votre application.
- `GatewayIntentBits.MessageContent` est aussi un intent privilégié : activez « Message Content Intent » seulement si votre bot en a vraiment besoin.
