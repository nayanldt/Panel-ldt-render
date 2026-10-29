require('dotenv').config();
const http = require('node:http');
const { REST, Routes, ChannelType } = require('discord.js');
const { buildMessage, createSentRecord, isAuthorized, readJson, sendJson, panelHtml } = require('./local-panel');
const { getSent, listSent, saveSent } = require('./panel-store');

const token = process.env.DISCORD_TOKEN;
const guildId = process.env.GUILD_ID;
const panelPassword = process.env.PANEL_PASSWORD;
const port = Number(process.env.PORT || 3000);

if (!token) throw new Error('DISCORD_TOKEN manquant dans les variables Render.');
if (!guildId || !/^\d{17,20}$/.test(guildId)) throw new Error('GUILD_ID invalide dans les variables Render.');
if (!panelPassword || panelPassword.length < 16) {
  throw new Error('PANEL_PASSWORD doit contenir au moins 16 caractères.');
}
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT invalide.');

const rest = new REST({ version: '10' }).setToken(token);
let emojiCache;
let emojiCacheExpiresAt = 0;
const server = http.createServer(async (request, response) => {
  const requestUrl = new URL(request.url, 'http://localhost');

  if (!isAuthorized(request)) {
    response.writeHead(401, {
      'WWW-Authenticate': 'Basic realm="LDT Embed Panel", charset="UTF-8"',
      'Cache-Control': 'no-store',
      'Content-Type': 'application/json; charset=utf-8'
    });
    response.end(JSON.stringify({ error: 'Authentification requise.' }));
    return;
  }

  if (request.method === 'GET' && requestUrl.pathname === '/') {
    response.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer'
    });
    response.end(panelHtml);
    return;
  }

  if (request.method === 'GET' && requestUrl.pathname === '/api/channels') {
    try {
      const channels = await rest.get(Routes.guildChannels(guildId));
      sendJson(response, 200, {
        guilds: [{
          id: guildId,
          name: process.env.GUILD_NAME || 'Serveur Discord',
          channels: channels
            .filter(channel => [ChannelType.GuildText, ChannelType.GuildAnnouncement].includes(channel.type))
            .map(channel => ({ id: channel.id, name: channel.name }))
        }]
      });
    } catch (error) {
      sendJson(response, 502, { error: error.message || 'Impossible de récupérer les salons Discord.' });
    }
    return;
  }

  if (request.method === 'GET' && requestUrl.pathname === '/api/emojis') {
    if (emojiCache && Date.now() < emojiCacheExpiresAt) {
      sendJson(response, 200, emojiCache);
      return;
    }
    try {
      const emojis = await rest.get(Routes.guildEmojis(guildId));
      const emojiList = emojis.map(emoji => ({
          id: emoji.id,
          name: emoji.name,
          animated: emoji.animated,
          guildId,
          guildName: process.env.GUILD_NAME || 'Serveur Discord',
          url: `https://cdn.discordapp.com/emojis/${emoji.id}.${emoji.animated ? 'gif' : 'png'}?size=64`
        }));
      emojiCache = { primaryGuildId: guildId, primaryGuildName: process.env.GUILD_NAME || null, emojis: emojiList };
      emojiCacheExpiresAt = Date.now() + 60_000;
      sendJson(response, 200, emojiCache);
    } catch (error) {
      sendJson(response, 502, { error: error.message || 'Impossible de récupérer les émojis Discord.' });
    }
    return;
  }

  if (request.method === 'GET' && requestUrl.pathname === '/api/bot') {
    try {
      const bot = await rest.get(Routes.user('@me'));
      sendJson(response, 200, {
        name: bot.global_name || bot.username,
        avatar: bot.avatar
          ? `https://cdn.discordapp.com/avatars/${bot.id}/${bot.avatar}.${bot.avatar.startsWith('a_') ? 'gif' : 'png'}?size=128`
          : null
      });
    } catch (error) {
      sendJson(response, 502, { error: error.message || 'Impossible de récupérer le profil du bot.' });
    }
    return;
  }

  if (request.method === 'GET' && requestUrl.pathname === '/api/sent') {
    try {
      sendJson(response, 200, { messages: listSent() });
    } catch (error) {
      sendJson(response, 500, { error: error.message || 'Impossible de lire l’historique des envois.' });
    }
    return;
  }

  if (request.method === 'POST' && requestUrl.pathname === '/api/send') {
    try {
      const data = await readJson(request);
      const channelId = String(data.channelId || '');
      const channels = await rest.get(Routes.guildChannels(guildId));
      const channel = channels.find(item => item.id === channelId
        && [ChannelType.GuildText, ChannelType.GuildAnnouncement].includes(item.type));
      if (!channel) {
        sendJson(response, 400, { error: 'Sélectionnez un salon texte valide de ce serveur.' });
        return;
      }

      const message = buildMessage(data);
      const sentMessage = await rest.post(Routes.channelMessages(channelId), {
        body: {
          ...(message.content ? { content: message.content } : {}),
          embeds: message.embeds.map(embed => embed.toJSON()),
          components: message.components.map(component => component.toJSON()),
          allowed_mentions: {
            parse: [],
            users: message.allowedMentions?.users || [],
            roles: message.allowedMentions?.roles || []
          }
        },
        ...(message.files.length ? {
          files: message.files.map(file => ({ data: file.attachment, name: file.name }))
        } : {})
      });
      try {
        saveSent(createSentRecord(data, message, sentMessage, channel, guildId));
      } catch (error) {
        sendJson(response, 507, { error: `Message envoyé (ID ${sentMessage.id}), mais l’archive n’a pas pu être enregistrée : ${error.message}` });
        return;
      }
      sendJson(response, 200, {
        message: `Message envoyé dans #${channel.name} · ID ${sentMessage.id}.`,
        id: sentMessage.id,
        url: `https://discord.com/channels/${guildId}/${channelId}/${sentMessage.id}`
      });
    } catch (error) {
      sendJson(response, 400, { error: error.message || 'Impossible d’envoyer cet embed.' });
    }
    return;
  }

  if (request.method === 'POST' && requestUrl.pathname === '/api/edit') {
    try {
      const data = await readJson(request);
      const messageId = String(data.messageId || '');
      if (!/^\d{17,20}$/.test(messageId)) {
        sendJson(response, 400, { error: 'ID de message Discord invalide.' });
        return;
      }
      const record = getSent(messageId);
      if (!record || record.guildId !== guildId) {
        sendJson(response, 404, { error: 'Ce message ne figure pas dans l’historique de ce serveur.' });
        return;
      }
      if (String(data.channelId || '') !== record.channelId) {
        sendJson(response, 400, { error: 'Le salon du message archivé ne peut pas être remplacé.' });
        return;
      }
      const channel = (await rest.get(Routes.guildChannels(guildId))).find(item => item.id === record.channelId
        && [ChannelType.GuildText, ChannelType.GuildAnnouncement].includes(item.type));
      if (!channel) {
        sendJson(response, 404, { error: 'Le salon du message archivé est indisponible.' });
        return;
      }
      const [existingMessage, bot] = await Promise.all([
        rest.get(Routes.channelMessage(record.channelId, messageId)),
        rest.get(Routes.user('@me'))
      ]);
      if (existingMessage.author?.id !== bot.id) {
        sendJson(response, 403, { error: 'Le bot ne peut modifier que ses propres messages.' });
        return;
      }
      const message = buildMessage(data);
      const attachments = [
        ...(existingMessage.attachments || []).map(file => ({
          id: file.id,
          filename: file.filename,
          ...(file.description ? { description: file.description } : {})
        })),
        ...message.files.map((file, index) => ({ id: String(index), filename: file.name }))
      ];
      const updatedMessage = await rest.patch(Routes.channelMessage(record.channelId, messageId), {
        body: {
          ...(message.content ? { content: message.content } : {}),
          embeds: message.embeds.map(embed => embed.toJSON()),
          components: message.components.map(component => component.toJSON()),
          allowed_mentions: {
            parse: [],
            users: message.allowedMentions?.users || [],
            roles: message.allowedMentions?.roles || []
          },
          attachments
        },
        ...(message.files.length ? {
          files: message.files.map(file => ({ data: file.attachment, name: file.name }))
        } : {})
      });
      try {
        const updatedRecord = createSentRecord(data, message, updatedMessage, channel, guildId);
        updatedRecord.createdAt = record.createdAt;
        saveSent(updatedRecord);
      } catch (error) {
        sendJson(response, 507, { error: `Message modifié (ID ${messageId}), mais l’archive n’a pas pu être mise à jour : ${error.message}` });
        return;
      }
      sendJson(response, 200, {
        message: `Message Discord ${messageId} modifié dans #${channel.name}.`,
        id: messageId,
        url: `https://discord.com/channels/${guildId}/${record.channelId}/${messageId}`
      });
    } catch (error) {
      sendJson(response, 400, { error: error.message || 'Impossible de modifier ce message Discord.' });
    }
    return;
  }

  sendJson(response, 404, { error: 'Route introuvable.' });
});

server.on('error', error => {
  console.error('Erreur du panneau Render :', error.message);
});
server.listen(port, '0.0.0.0', () => {
  console.log(`Panneau Render à l’écoute sur le port ${port}.`);
});
