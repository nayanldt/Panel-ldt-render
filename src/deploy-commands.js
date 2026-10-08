require('dotenv').config();
const { REST, Routes, SlashCommandBuilder, PermissionFlagsBits, ChannelType } = require('discord.js');

function validateSnowflake(value, name) {
  if (!value || !/^[0-9]+$/.test(value)) {
    throw new Error(`La variable d'environnement ${name} doit être un snowflake Discord valide. Vérifiez votre .env.`);
  }
}

function validateDeployEnv() {
  if (!process.env.DISCORD_TOKEN) throw new Error('DISCORD_TOKEN manquant dans .env');
  if (!process.env.CLIENT_ID) throw new Error('CLIENT_ID manquant dans .env');
  if (!process.env.GUILD_ID) throw new Error('GUILD_ID manquant dans .env');
  validateSnowflake(process.env.CLIENT_ID, 'CLIENT_ID');
  validateSnowflake(process.env.GUILD_ID, 'GUILD_ID');
}

const commands = [
  new SlashCommandBuilder().setName('webldt').setDescription('Affiche le site officiel LDT+').toJSON(),
  new SlashCommandBuilder().setName('status').setDescription('Affiche la page de statut des services').toJSON(),
  new SlashCommandBuilder().setName('actus').setDescription('Affiche les dernières actualités').toJSON(),
  new SlashCommandBuilder().setName('ldtmod').setDescription('Affiche le Wiki LDT Modding').toJSON(),
  new SlashCommandBuilder().setName('twitch').setDescription('Affiche la chaîne Twitch').toJSON(),
  new SlashCommandBuilder().setName('kinecticpartner').setDescription('Affiche le lien partenaire Kinetic Hosting').toJSON(),
  new SlashCommandBuilder().setName('ban').setDescription('Bannir un utilisateur avec raison').setDefaultMemberPermissions(PermissionFlagsBits.BanMembers).addUserOption(option => option.setName('utilisateur').setDescription('Membre à bannir').setRequired(true)).addStringOption(option => option.setName('raison').setDescription('Raison du bannissement').setRequired(true)).addIntegerOption(option => option.setName('jours').setDescription('Nombre de jours de messages à supprimer').setMinValue(0).setMaxValue(7)).toJSON(),
  new SlashCommandBuilder().setName('kick').setDescription('Expulser un utilisateur avec raison').setDefaultMemberPermissions(PermissionFlagsBits.KickMembers).addUserOption(option => option.setName('utilisateur').setDescription('Membre à expulser').setRequired(true)).addStringOption(option => option.setName('raison').setDescription('Raison de l’expulsion').setRequired(true)).toJSON(),
  new SlashCommandBuilder().setName('mute').setDescription('Muter un utilisateur pour une durée donnée').setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers).addUserOption(option => option.setName('utilisateur').setDescription('Membre à muter').setRequired(true)).addIntegerOption(option => option.setName('duree').setDescription('Durée en minutes').setRequired(true).setMinValue(1).setMaxValue(10080)).addStringOption(option => option.setName('raison').setDescription('Raison du mute')).toJSON(),
  new SlashCommandBuilder().setName('warn').setDescription('Avertir un utilisateur avec une raison').setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers).addUserOption(option => option.setName('utilisateur').setDescription('Membre à avertir').setRequired(true)).addStringOption(option => option.setName('raison').setDescription('Raison de l’avertissement').setRequired(true)).toJSON(),
  new SlashCommandBuilder().setName('ticket').setDescription('Gérer les tickets du serveur').setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels).addSubcommand(subcommand => subcommand.setName('setup').setDescription('Créer la configuration du système de tickets').addChannelOption(option => option.setName('salon').setDescription('Salon où envoyer le message').addChannelTypes(ChannelType.GuildText))).addSubcommand(subcommand => subcommand.setName('close').setDescription('Fermer un ticket')).toJSON(),
  new SlashCommandBuilder().setName('giveaway').setDescription('Lancer un giveaway').setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages).addIntegerOption(option => option.setName('duree').setDescription('Durée du giveaway en secondes').setRequired(true).setMinValue(10)).addStringOption(option => option.setName('prix').setDescription('Prix du giveaway').setRequired(true)).addChannelOption(option => option.setName('salon').setDescription('Salon où envoyer le giveaway').addChannelTypes(ChannelType.GuildText)).toJSON(),
  new SlashCommandBuilder().setName('announce').setDescription('Faire une annonce sur le serveur').setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages).addStringOption(option => option.setName('message').setDescription('Message à annoncer').setRequired(true)).addChannelOption(option => option.setName('salon').setDescription('Salon cible').addChannelTypes(ChannelType.GuildText)).toJSON(),
  new SlashCommandBuilder()
    .setName('embed')
    .setDescription('Créer et envoyer un embed personnalisé')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .addStringOption(option => option.setName('titre').setDescription('Titre de l’embed'))
    .addStringOption(option => option.setName('description').setDescription('Description de l’embed'))
    .addStringOption(option => option.setName('couleur').setDescription('Couleur hexadécimale, par exemple #5865F2'))
    .addStringOption(option => option.setName('auteur').setDescription('Nom de l’auteur'))
    .addStringOption(option => option.setName('icone_auteur').setDescription('URL de l’icône de l’auteur'))
    .addStringOption(option => option.setName('footer').setDescription('Texte du footer'))
    .addStringOption(option => option.setName('icone_footer').setDescription('URL de l’icône du footer'))
    .addBooleanOption(option => option.setName('timestamp').setDescription('Ajouter la date et l’heure actuelles'))
    .addStringOption(option => option.setName('url').setDescription('URL liée au titre'))
    .addStringOption(option => option.setName('image').setDescription('URL de l’image principale'))
    .addStringOption(option => option.setName('thumbnail').setDescription('URL de la miniature'))
    .addStringOption(option => option.setName('champs').setDescription('Un champ par ligne : Nom | Valeur | inline'))
    .addUserOption(option => option.setName('mention_utilisateur').setDescription('Utilisateur à mentionner'))
    .addRoleOption(option => option.setName('mention_role').setDescription('Rôle à mentionner'))
    .addStringOption(option => option.setName('bouton1_texte').setDescription('Texte du premier bouton'))
    .addStringOption(option => option.setName('bouton1_url').setDescription('URL du premier bouton'))
    .addStringOption(option => option.setName('bouton2_texte').setDescription('Texte du deuxième bouton'))
    .addStringOption(option => option.setName('bouton2_url').setDescription('URL du deuxième bouton'))
    .addStringOption(option => option.setName('bouton3_texte').setDescription('Texte du troisième bouton'))
    .addStringOption(option => option.setName('bouton3_url').setDescription('URL du troisième bouton'))
    .addStringOption(option => option.setName('bouton4_texte').setDescription('Texte du quatrième bouton'))
    .addStringOption(option => option.setName('bouton4_url').setDescription('URL du quatrième bouton'))
    .addStringOption(option => option.setName('bouton5_texte').setDescription('Texte du cinquième bouton'))
    .addStringOption(option => option.setName('bouton5_url').setDescription('URL du cinquième bouton'))
    .addChannelOption(option => option.setName('salon').setDescription('Salon où envoyer l’embed').addChannelTypes(ChannelType.GuildText))
    .toJSON(),
  new SlashCommandBuilder().setName('say').setDescription('Faire répéter un message par le bot').setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages).addStringOption(option => option.setName('message').setDescription('Message à répéter').setRequired(true)).addChannelOption(option => option.setName('salon').setDescription('Salon cible').addChannelTypes(ChannelType.GuildText)).toJSON(),
  new SlashCommandBuilder().setName('invite').setDescription('Afficher le classement des invitations de la semaine').toJSON(),
  new SlashCommandBuilder().setName('mod').setDescription('Commandes de modération rapide').setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages).addSubcommand(subcommand => subcommand.setName('clear').setDescription('Supprimer un nombre défini de messages').addIntegerOption(option => option.setName('nombre').setDescription('Nombre de messages à supprimer').setRequired(true).setMinValue(1).setMaxValue(100))).toJSON(),
  new SlashCommandBuilder().setName('ping').setDescription('Afficher la latence du bot et de l’API').toJSON(),
  new SlashCommandBuilder().setName('poll').setDescription('Créer un sondage avec plusieurs options').setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages).addStringOption(option => option.setName('question').setDescription('Question du sondage').setRequired(true)).addStringOption(option => option.setName('options').setDescription('Options séparées par des |').setRequired(true)).addChannelOption(option => option.setName('salon').setDescription('Salon où envoyer le sondage').addChannelTypes(ChannelType.GuildText)).toJSON(),
  new SlashCommandBuilder().setName('set').setDescription('Configurer les messages automatiques du serveur').setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild).addSubcommand(subcommand => subcommand.setName('depart').setDescription('Définir un message de départ').addStringOption(option => option.setName('message').setDescription('Message envoyé au départ').setRequired(true))).addSubcommand(subcommand => subcommand.setName('welcome').setDescription('Définir un message de bienvenue').addStringOption(option => option.setName('message').setDescription('Message de bienvenue').setRequired(true))).toJSON(),
  new SlashCommandBuilder().setName('dm').setDescription('Envoyer un message privé à un membre').setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages).addUserOption(option => option.setName('utilisateur').setDescription('Membre cible').setRequired(true)).addStringOption(option => option.setName('message').setDescription('Message à envoyer').setRequired(true)).toJSON(),
  new SlashCommandBuilder().setName('dmall').setDescription('Envoyer un message privé à tous les membres').setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages).addStringOption(option => option.setName('message').setDescription('Message à envoyer à tous').setRequired(true)).toJSON(),
  new SlashCommandBuilder().setName('info').setDescription('Afficher des informations utiles').addSubcommand(subcommand => subcommand.setName('serveur').setDescription('Afficher les informations du serveur')).addSubcommand(subcommand => subcommand.setName('membre').setDescription('Afficher les informations d’un membre').addUserOption(option => option.setName('membre').setDescription('Membre à consulter'))).toJSON()
];

validateDeployEnv();
const rest = new REST({ version: '10' }).setToken(process.env.DISCORD_TOKEN);

(async () => {
  try {
    console.log('Déploiement des commandes slash...');
    await rest.put(
      Routes.applicationGuildCommands(process.env.CLIENT_ID, process.env.GUILD_ID),
      { body: commands }
    );
    console.log('Commandes slash déployées avec succès.');
  } catch (error) {
    console.error(error);
  }
})();
