require('dotenv').config();
const {
  Client,
  GatewayIntentBits,
  Partials,
  EmbedBuilder,
  SlashCommandBuilder,
  PermissionFlagsBits,
  Routes,
  REST,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelType,
  ActivityType
} = require('discord.js');
const { startLocalPanel } = require('./src/local-panel');

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMembers,
    GatewayIntentBits.GuildMessages
  ],
  partials: [Partials.Channel]
});

const welcomeMessages = new Map();
const leaveMessages = new Map();
const ticketCategories = new Map();

const commands = [
  new SlashCommandBuilder().setName('webldt').setDescription('Affiche le site officiel LDT+').toJSON(),
  new SlashCommandBuilder().setName('status').setDescription('Affiche la page de statut des services').toJSON(),
  new SlashCommandBuilder().setName('actus').setDescription('Affiche les dernières actualités').toJSON(),
  new SlashCommandBuilder().setName('ldtmod').setDescription('Affiche le Wiki LDT Modding').toJSON(),
  new SlashCommandBuilder().setName('twitch').setDescription('Affiche la chaîne Twitch').toJSON(),
  new SlashCommandBuilder().setName('kinecticpartner').setDescription('Affiche le lien partenaire Kinetic Hosting').toJSON(),

  new SlashCommandBuilder()
    .setName('ban')
    .setDescription('Bannir un utilisateur avec raison')
    .setDefaultMemberPermissions(PermissionFlagsBits.BanMembers)
    .addUserOption(option => option.setName('utilisateur').setDescription('Membre à bannir').setRequired(true))
    .addStringOption(option => option.setName('raison').setDescription('Raison du bannissement').setRequired(true))
    .addIntegerOption(option => option.setName('jours').setDescription('Nombre de jours de messages à supprimer').setMinValue(0).setMaxValue(7))
    .toJSON(),

  new SlashCommandBuilder()
    .setName('kick')
    .setDescription('Expulser un utilisateur avec raison')
    .setDefaultMemberPermissions(PermissionFlagsBits.KickMembers)
    .addUserOption(option => option.setName('utilisateur').setDescription('Membre à expulser').setRequired(true))
    .addStringOption(option => option.setName('raison').setDescription('Raison de l’expulsion').setRequired(true))
    .toJSON(),

  new SlashCommandBuilder()
    .setName('mute')
    .setDescription('Muter un utilisateur pour une durée donnée')
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addUserOption(option => option.setName('utilisateur').setDescription('Membre à muter').setRequired(true))
    .addIntegerOption(option => option.setName('duree').setDescription('Durée en minutes').setRequired(true).setMinValue(1).setMaxValue(10080))
    .addStringOption(option => option.setName('raison').setDescription('Raison du mute'))
    .toJSON(),

  new SlashCommandBuilder()
    .setName('warn')
    .setDescription('Avertir un utilisateur avec une raison')
    .setDefaultMemberPermissions(PermissionFlagsBits.ModerateMembers)
    .addUserOption(option => option.setName('utilisateur').setDescription('Membre à avertir').setRequired(true))
    .addStringOption(option => option.setName('raison').setDescription('Raison de l’avertissement').setRequired(true))
    .toJSON(),

  new SlashCommandBuilder()
    .setName('ticket')
    .setDescription('Gérer les tickets du serveur')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageChannels)
    .addSubcommand(subcommand => subcommand.setName('setup').setDescription('Créer la configuration du système de tickets').addChannelOption(option => option.setName('salon').setDescription('Salon où envoyer le message').addChannelTypes(ChannelType.GuildText)))
    .addSubcommand(subcommand => subcommand.setName('close').setDescription('Fermer un ticket'))
    .toJSON(),

  new SlashCommandBuilder()
    .setName('giveaway')
    .setDescription('Lancer un giveaway')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .addIntegerOption(option => option.setName('duree').setDescription('Durée du giveaway en secondes').setRequired(true).setMinValue(10))
    .addStringOption(option => option.setName('prix').setDescription('Prix du giveaway').setRequired(true))
    .addChannelOption(option => option.setName('salon').setDescription('Salon où envoyer le giveaway').addChannelTypes(ChannelType.GuildText))
    .toJSON(),

  new SlashCommandBuilder()
    .setName('announce')
    .setDescription('Faire une annonce sur le serveur')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .addStringOption(option => option.setName('message').setDescription('Message à annoncer').setRequired(true))
    .addChannelOption(option => option.setName('salon').setDescription('Salon cible').addChannelTypes(ChannelType.GuildText))
    .toJSON(),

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

  new SlashCommandBuilder()
    .setName('say')
    .setDescription('Faire répéter un message par le bot')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .addStringOption(option => option.setName('message').setDescription('Message à répéter').setRequired(true))
    .addChannelOption(option => option.setName('salon').setDescription('Salon cible').addChannelTypes(ChannelType.GuildText))
    .toJSON(),

  new SlashCommandBuilder()
    .setName('invite')
    .setDescription('Afficher le classement des invitations de la semaine')
    .toJSON(),

  new SlashCommandBuilder()
    .setName('mod')
    .setDescription('Commandes de modération rapide')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .addSubcommand(subcommand => subcommand.setName('clear').setDescription('Supprimer un nombre défini de messages').addIntegerOption(option => option.setName('nombre').setDescription('Nombre de messages à supprimer').setRequired(true).setMinValue(1).setMaxValue(100)))
    .toJSON(),

  new SlashCommandBuilder()
    .setName('ping')
    .setDescription('Afficher la latence du bot et de l’API')
    .toJSON(),

  new SlashCommandBuilder()
    .setName('poll')
    .setDescription('Créer un sondage avec plusieurs options')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .addStringOption(option => option.setName('question').setDescription('Question du sondage').setRequired(true))
    .addStringOption(option => option.setName('options').setDescription('Options séparées par des |').setRequired(true))
    .addChannelOption(option => option.setName('salon').setDescription('Salon où envoyer le sondage').addChannelTypes(ChannelType.GuildText))
    .toJSON(),

  new SlashCommandBuilder()
    .setName('set')
    .setDescription('Configurer les messages automatiques du serveur')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand(subcommand => subcommand.setName('depart').setDescription('Définir un message de départ').addStringOption(option => option.setName('message').setDescription('Message envoyé au départ').setRequired(true)))
    .addSubcommand(subcommand => subcommand.setName('welcome').setDescription('Définir un message de bienvenue').addStringOption(option => option.setName('message').setDescription('Message de bienvenue').setRequired(true)))
    .toJSON(),

  new SlashCommandBuilder()
    .setName('dm')
    .setDescription('Envoyer un message privé à un membre')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .addUserOption(option => option.setName('utilisateur').setDescription('Membre cible').setRequired(true))
    .addStringOption(option => option.setName('message').setDescription('Message à envoyer').setRequired(true))
    .toJSON(),

  new SlashCommandBuilder()
    .setName('dmall')
    .setDescription('Envoyer un message privé à tous les membres')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)
    .addStringOption(option => option.setName('message').setDescription('Message à envoyer à tous').setRequired(true))
    .toJSON(),

  new SlashCommandBuilder()
    .setName('info')
    .setDescription('Afficher des informations utiles')
    .addSubcommand(subcommand => subcommand.setName('serveur').setDescription('Afficher les informations du serveur'))
    .addSubcommand(subcommand => subcommand.setName('membre').setDescription('Afficher les informations d’un membre').addUserOption(option => option.setName('membre').setDescription('Membre à consulter')))
    .toJSON()
];

function createBaseEmbed(title, description, color = 0x3498db) {
  return new EmbedBuilder()
    .setColor(color)
    .setTitle(title)
    .setDescription(description)
    .setTimestamp()
    .setFooter({ text: 'LDT+ • Bot officiel' });
}

function createLinkEmbed(title, description, url) {
  return createBaseEmbed(title, description)
    .setURL(url)
    .addFields({ name: 'Lien', value: `[Ouvrir](${url})` });
}

async function resolveTargetChannel(interaction, channelOptionName = 'salon') {
  const channelOption = interaction.options.getChannel(channelOptionName);
  if (channelOption && channelOption.isTextBased()) {
    return channelOption;
  }
  return interaction.channel;
}

client.once('ready', async () => {
  console.log(`✅ Bot connecté en tant que ${client.user.tag}`);

  await client.user.setPresence({
    activities: [{ name: 'V1.3', type: ActivityType.Custom }],
    status: 'online'
  });

  try {
    await client.application.fetch();
    await client.application.edit({
      description: 'Commandes disponibles :\n• /webldt\n• /status\n• /actus\n• /ldtmod'
    });
    console.log('✅ Description du profil Discord mise à jour avec les commandes du bot.');
  } catch (error) {
    console.error('Impossible de mettre à jour la description du profil Discord :', error);
  }

  try {
    startLocalPanel(client);
  } catch (error) {
    console.error('Impossible de démarrer le panneau local :', error);
  }
});

client.on('guildMemberAdd', async (member) => {
  const template = welcomeMessages.get(member.guild.id);
  if (!template) return;
  const channel = member.guild.systemChannel || member.guild.channels.cache.find(ch => ch.isTextBased());
  if (channel) {
    await channel.send(template.replace('{user}', member.user.tag).replace('{server}', member.guild.name));
  }
});

client.on('guildMemberRemove', async (member) => {
  const template = leaveMessages.get(member.guild.id);
  if (!template) return;
  const channel = member.guild.systemChannel || member.guild.channels.cache.find(ch => ch.isTextBased());
  if (channel) {
    await channel.send(template.replace('{user}', member.user.tag).replace('{server}', member.guild.name));
  }
});

client.on('interactionCreate', async (interaction) => {
  if (interaction.isButton()) {
    if (interaction.customId === 'create-ticket') {
      const guild = interaction.guild;
      const categoryId = ticketCategories.get(guild.id);
      const category = categoryId ? await guild.channels.fetch(categoryId).catch(() => null) : null;
      const channelName = `ticket-${interaction.user.username.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 20)}`;
      const ticketChannel = await guild.channels.create({
        name: channelName,
        type: ChannelType.GuildText,
        parent: category?.id
      });
      await ticketChannel.permissionOverwrites.edit(guild.roles.everyone, { ViewChannel: false });
      await ticketChannel.permissionOverwrites.edit(interaction.user.id, { ViewChannel: true, SendMessages: true, ReadMessageHistory: true });
      await ticketChannel.send({
        embeds: [createBaseEmbed('🎫 Ticket créé', `Bonjour ${interaction.user}, décris ton problème ici. Un membre du staff répondra bientôt.`)],
        content: `${interaction.user}`
      });
      await interaction.reply({ content: `Ticket créé : ${ticketChannel}`, ephemeral: true });
    }
    return;
  }

  if (!interaction.isChatInputCommand()) return;

  try {
    if (interaction.commandName === 'webldt') {
      await interaction.reply({ embeds: [createLinkEmbed('🌐 Site officiel LDT+', 'Voici le site officiel LDT+.', 'https://ldt-plus.odoo.com/')], ephemeral: true });
      return;
    }

    if (interaction.commandName === 'status') {
      await interaction.reply({ embeds: [createLinkEmbed('🟢 Statut des services LDT+', 'Voici la page de statut des services.', 'https://ldt-plus.odoo.com/ldt-status')], ephemeral: true });
      return;
    }

    if (interaction.commandName === 'actus') {
      await interaction.reply({ embeds: [createLinkEmbed('📰 Actualités LDT+', 'Voici les dernières actualités.', 'https://ldt-plus.odoo.com/actus')], ephemeral: true });
      return;
    }

    if (interaction.commandName === 'ldtmod') {
      const row = new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setLabel('Wiki LDT Modding')
          .setStyle(ButtonStyle.Link)
          .setURL('https://wiki-ldt-modding.odoo.com/')
      );
      await interaction.reply({
        embeds: [createLinkEmbed('Wiki LDT Modding', 'Retrouvez la documentation et les ressources du modding LDT.', 'https://wiki-ldt-modding.odoo.com/')],
        components: [row],
        ephemeral: true
      });
      return;
    }

    if (interaction.commandName === 'twitch') {
      await interaction.reply({ embeds: [createLinkEmbed('🎮 Chaîne Twitch de NayanLDT', 'Voici la chaîne Twitch.', 'https://www.twitch.tv/nayanldt')], ephemeral: true });
      return;
    }

    if (interaction.commandName === 'kinecticpartner') {
      await interaction.reply({ embeds: [createLinkEmbed('🚀 Lien partenaire Kinetic Hosting', 'Voici le lien partenaire Kinetic Hosting.', 'https://billing.kinetichosting.com/aff.php?aff=1264')], ephemeral: true });
      return;
    }

    if (interaction.commandName === 'ban') {
      const member = interaction.options.getMember('utilisateur');
      const reason = interaction.options.getString('raison') || 'Aucune raison fournie';
      const deleteDays = interaction.options.getInteger('jours') || 0;
      if (!member || !member.bannable) {
        await interaction.reply({ content: 'Impossible de bannir cet utilisateur.', ephemeral: true });
        return;
      }
      await member.ban({ deleteMessageSeconds: deleteDays * 86400, reason });
      await interaction.reply({ embeds: [createBaseEmbed('🔨 Utilisateur banni', `${member.user.tag} a été banni pour : ${reason}`)], ephemeral: true });
      return;
    }

    if (interaction.commandName === 'kick') {
      const member = interaction.options.getMember('utilisateur');
      const reason = interaction.options.getString('raison') || 'Aucune raison fournie';
      if (!member || !member.kickable) {
        await interaction.reply({ content: 'Impossible d’expulser cet utilisateur.', ephemeral: true });
        return;
      }
      await member.kick(reason);
      await interaction.reply({ embeds: [createBaseEmbed('👢 Utilisateur expulsé', `${member.user.tag} a été expulsé pour : ${reason}`)], ephemeral: true });
      return;
    }

    if (interaction.commandName === 'mute') {
      const member = interaction.options.getMember('utilisateur');
      const duration = interaction.options.getInteger('duree');
      const reason = interaction.options.getString('raison') || 'Aucune raison fournie';
      if (!member) {
        await interaction.reply({ content: 'Utilisateur introuvable.', ephemeral: true });
        return;
      }
      await member.timeout(duration * 60 * 1000, reason);
      await interaction.reply({ embeds: [createBaseEmbed('🤫 Utilisateur muté', `${member.user.tag} a été muté pendant ${duration} minute(s) pour : ${reason}`)], ephemeral: true });
      return;
    }

    if (interaction.commandName === 'warn') {
      const member = interaction.options.getMember('utilisateur');
      const reason = interaction.options.getString('raison') || 'Aucune raison fournie';
      if (!member) {
        await interaction.reply({ content: 'Utilisateur introuvable.', ephemeral: true });
        return;
      }
      await interaction.reply({ embeds: [createBaseEmbed('⚠️ Avertissement', `${member.user.tag} a été averti pour : ${reason}`)], ephemeral: true });
      return;
    }

    if (interaction.commandName === 'ticket') {
      const subcommand = interaction.options.getSubcommand();
      if (subcommand === 'setup') {
        const targetChannel = interaction.options.getChannel('salon') || interaction.channel;
        const guild = interaction.guild;
        const category = await guild.channels.create({
          name: '🎫 tickets',
          type: ChannelType.GuildCategory
        });
        ticketCategories.set(guild.id, category.id);
        const row = new ActionRowBuilder().addComponents(
          new ButtonBuilder().setCustomId('create-ticket').setLabel('Créer un ticket').setStyle(ButtonStyle.Primary).setEmoji('🎫')
        );
        await targetChannel.send({
          content: 'Cliquez sur le bouton pour créer un ticket.',
          components: [row]
        });
        await interaction.reply({ content: `Configuration des tickets créée dans ${targetChannel}.`, ephemeral: true });
        return;
      }

      if (subcommand === 'close') {
        if (!interaction.channel.name.startsWith('ticket-')) {
          await interaction.reply({ content: 'Cette commande ne peut être utilisée que dans un salon de ticket.', ephemeral: true });
          return;
        }
        await interaction.reply({ content: 'Fermeture du ticket en cours…', ephemeral: true });
        setTimeout(() => interaction.channel.delete().catch(() => {}), 3000);
        return;
      }
    }

    if (interaction.commandName === 'giveaway') {
      const duration = interaction.options.getInteger('duree');
      const prize = interaction.options.getString('prix');
      const channel = await resolveTargetChannel(interaction);
      const embed = createBaseEmbed('🎉 Giveaway', `Réagis avec 🎉 pour tenter de gagner : **${prize}**\nDurée : ${duration} secondes`);
      const message = await channel.send({ embeds: [embed] });
      await message.react('🎉');
      setTimeout(async () => {
        try {
          const reaction = message.reactions.cache.get('🎉');
          const users = await reaction.users.fetch();
          const participants = users.filter((user) => !user.bot);
          const winner = participants.random();
          if (winner) {
            await channel.send({ embeds: [createBaseEmbed('🏆 Giveaway terminé', `Le gagnant est **${winner.tag}** pour **${prize}**`)] });
          } else {
            await channel.send({ embeds: [createBaseEmbed('🏆 Giveaway terminé', `Aucun participant n’a été trouvé pour **${prize}**.`)] });
          }
        } catch (error) {
          console.error(error);
        }
      }, duration * 1000);
      await interaction.reply({ content: `Giveaway lancé dans ${channel}.`, ephemeral: true });
      return;
    }

    if (interaction.commandName === 'announce') {
      const message = interaction.options.getString('message');
      const channel = await resolveTargetChannel(interaction);
      await channel.send({ embeds: [createBaseEmbed('📢 Annonce', message)] });
      await interaction.reply({ content: `Annonce envoyée dans ${channel}.`, ephemeral: true });
      return;
    }

    if (interaction.commandName === 'embed') {
      try {
        const title = interaction.options.getString('titre');
        const description = interaction.options.getString('description');
        const colorInput = interaction.options.getString('couleur');
        const author = interaction.options.getString('auteur');
        const authorIcon = interaction.options.getString('icone_auteur');
        const footer = interaction.options.getString('footer');
        const footerIcon = interaction.options.getString('icone_footer');
        const embedUrl = interaction.options.getString('url');
        const image = interaction.options.getString('image');
        const thumbnail = interaction.options.getString('thumbnail');
        const rawFields = interaction.options.getString('champs');
        const user = interaction.options.getUser('mention_utilisateur');
        const role = interaction.options.getRole('mention_role');
        const color = colorInput ? colorInput.replace(/^#/, '') : null;

        if (color && !/^[0-9a-fA-F]{6}$/.test(color)) {
          throw new Error('La couleur doit être un code hexadécimal sur 6 caractères, par exemple #5865F2.');
        }
        if (authorIcon && !author) throw new Error('Ajoutez un nom d’auteur pour utiliser son icône.');
        if (footerIcon && !footer) throw new Error('Ajoutez un texte de footer pour utiliser son icône.');

        const embed = new EmbedBuilder();
        if (title) embed.setTitle(title);
        if (description) embed.setDescription(description);
        if (color) embed.setColor(parseInt(color, 16));
        if (author) embed.setAuthor({ name: author, ...(authorIcon ? { iconURL: authorIcon } : {}) });
        if (footer) embed.setFooter({ text: footer, ...(footerIcon ? { iconURL: footerIcon } : {}) });
        if (interaction.options.getBoolean('timestamp')) embed.setTimestamp();
        if (embedUrl) embed.setURL(embedUrl);
        if (image) embed.setImage(image);
        if (thumbnail) embed.setThumbnail(thumbnail);

        if (rawFields) {
          const fields = rawFields.split('\n').map(line => line.trim()).filter(Boolean).map(line => {
            const parts = line.split('|').map(part => part.trim());
            const name = parts.shift();
            const inlineValue = parts[parts.length - 1]?.toLowerCase();
            const inline = inlineValue === 'true' || inlineValue === 'oui';
            if (inlineValue === 'true' || inlineValue === 'false' || inlineValue === 'oui' || inlineValue === 'non') parts.pop();
            return { name, value: parts.join(' | '), inline };
          });
          if (fields.length > 25) throw new Error('Un embed ne peut pas contenir plus de 25 champs.');
          if (fields.some(field => !field.name || !field.value)) {
            throw new Error('Chaque champ doit contenir un nom et une valeur : Nom | Valeur | inline.');
          }
          embed.addFields(fields);
        }

        const buttons = [];
        for (let index = 1; index <= 5; index += 1) {
          const label = interaction.options.getString(`bouton${index}_texte`);
          const buttonUrl = interaction.options.getString(`bouton${index}_url`);
          if (Boolean(label) !== Boolean(buttonUrl)) {
            throw new Error(`Le bouton ${index} doit avoir un texte et une URL.`);
          }
          if (label) {
            buttons.push(new ButtonBuilder().setLabel(label).setStyle(ButtonStyle.Link).setURL(buttonUrl));
          }
        }

        if (!title && !description && !author && !footer && !image && !thumbnail && !rawFields) {
          throw new Error('Ajoutez au moins un élément visible à l’embed.');
        }

        const components = [];
        for (let index = 0; index < buttons.length; index += 5) {
          components.push(new ActionRowBuilder().addComponents(buttons.slice(index, index + 5)));
        }
        const mentions = [user ? `${user}` : '', role ? `${role}` : ''].filter(Boolean).join(' ');
        const channel = await resolveTargetChannel(interaction);
        await channel.send({
          ...(mentions ? { content: mentions, allowedMentions: { users: user ? [user.id] : [], roles: role ? [role.id] : [] } } : {}),
          embeds: [embed],
          components
        });
        await interaction.reply({ content: `Embed envoyé dans ${channel}.`, ephemeral: true });
      } catch (error) {
        await interaction.reply({ content: error.message || 'Impossible de créer cet embed.', ephemeral: true });
      }
      return;
    }

    if (interaction.commandName === 'say') {
      const message = interaction.options.getString('message');
      const channel = await resolveTargetChannel(interaction);
      await channel.send(message);
      await interaction.reply({ content: `Message envoyé dans ${channel}.`, ephemeral: true });
      return;
    }

    if (interaction.commandName === 'invite') {
      const invites = await interaction.guild.invites.fetch();
      const sorted = [...invites.values()].sort((a, b) => b.uses - a.uses).slice(0, 10);
      const description = sorted.length > 0
        ? sorted.map((invite, index) => `${index + 1}. ${invite.inviter?.tag || 'Inconnu'} — ${invite.uses} utilisation(s)`).join('\n')
        : 'Aucune invitation trouvée.';
      await interaction.reply({ embeds: [createBaseEmbed('📊 Classement des invitations', description)], ephemeral: true });
      return;
    }

    if (interaction.commandName === 'mod') {
      const subcommand = interaction.options.getSubcommand();
      if (subcommand === 'clear') {
        const amount = interaction.options.getInteger('nombre');
        const channel = interaction.channel;
        const messages = await channel.messages.fetch({ limit: amount });
        await channel.bulkDelete(messages, true);
        await interaction.reply({ content: `${amount} message(s) supprimé(s).`, ephemeral: true });
        return;
      }
    }

    if (interaction.commandName === 'ping') {
      const latency = Date.now() - interaction.createdTimestamp;
      await interaction.reply({ embeds: [createBaseEmbed('🏓 Ping', `Latence bot : ${latency}ms\nLatence API : ${client.ws.ping}ms`)], ephemeral: true });
      return;
    }

    if (interaction.commandName === 'poll') {
      const question = interaction.options.getString('question');
      const rawOptions = interaction.options.getString('options').split('|').map(option => option.trim()).filter(Boolean);
      const channel = await resolveTargetChannel(interaction);
      const emojiList = ['1️⃣', '2️⃣', '3️⃣', '4️⃣', '5️⃣', '6️⃣', '7️⃣', '8️⃣', '9️⃣'];
      const embed = createBaseEmbed('📊 Sondage', `**${question}**\n\n${rawOptions.map((option, index) => `${emojiList[index]} ${option}`).join('\n')}`);
      const message = await channel.send({ embeds: [embed] });
      for (const [index] of rawOptions.entries()) {
        await message.react(emojiList[index]);
      }
      await interaction.reply({ content: `Sondage créé dans ${channel}.`, ephemeral: true });
      return;
    }

    if (interaction.commandName === 'set') {
      const subcommand = interaction.options.getSubcommand();
      const message = interaction.options.getString('message');
      if (subcommand === 'depart') {
        leaveMessages.set(interaction.guild.id, message);
        await interaction.reply({ content: 'Message de départ défini.', ephemeral: true });
        return;
      }
      if (subcommand === 'welcome') {
        welcomeMessages.set(interaction.guild.id, message);
        await interaction.reply({ content: 'Message de bienvenue défini.', ephemeral: true });
        return;
      }
    }

    if (interaction.commandName === 'dm') {
      const message = interaction.options.getString('message');
      const user = interaction.options.getUser('utilisateur');
      if (!user) {
        await interaction.reply({ content: 'Utilisateur introuvable.', ephemeral: true });
        return;
      }
      await user.send(message);
      await interaction.reply({ content: `Message envoyé à ${user.tag}.`, ephemeral: true });
      return;
    }

    if (interaction.commandName === 'dmall') {
      const message = interaction.options.getString('message');
      for (const member of interaction.guild.members.cache.values()) {
        if (!member.user.bot) {
          await member.user.send(message).catch(() => {});
        }
      }
      await interaction.reply({ content: 'Message envoyé à tous les membres.', ephemeral: true });
      return;
    }

    if (interaction.commandName === 'info') {
      const subcommand = interaction.options.getSubcommand();
      if (subcommand === 'serveur') {
        const embed = createBaseEmbed('ℹ️ Informations du serveur', `Nom : ${interaction.guild.name}\nMembres : ${interaction.guild.memberCount}\nPropriétaire : <@${interaction.guild.ownerId}>\nCréé le : ${interaction.guild.createdAt.toLocaleDateString('fr-FR')}`);
        await interaction.reply({ embeds: [embed], ephemeral: true });
        return;
      }

      if (subcommand === 'membre') {
        const member = interaction.options.getMember('membre') || interaction.member;
        const embed = createBaseEmbed('ℹ️ Informations du membre', `Nom : ${member.user.tag}\nID : ${member.id}\nA rejoint le : ${member.joinedAt?.toLocaleDateString('fr-FR') || 'Inconnu'}`);
        await interaction.reply({ embeds: [embed], ephemeral: true });
        return;
      }
    }

    await interaction.reply({ content: 'Commande non implémentée.', ephemeral: true });
  } catch (error) {
    console.error(error);
    await interaction.reply({ content: 'Une erreur est survenue.', ephemeral: true });
  }
});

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

async function main() {
  validateDeployEnv();
  const rest = new REST({ version: '10' }).setToken(process.env.DISCORD_TOKEN);

  try {
    console.log('🔄 Déploiement des commandes slash...');
    await rest.put(
      Routes.applicationGuildCommands(process.env.CLIENT_ID, process.env.GUILD_ID),
      { body: commands }
    );
    console.log('✅ Commandes slash déployées.');
  } catch (error) {
    console.error('Erreur lors du déploiement des commandes :', error);
  }

  client.login(process.env.DISCORD_TOKEN);
}

main();
