const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { timingSafeEqual } = require('node:crypto');
const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelType,
  EmbedBuilder
} = require('discord.js');
const { getSent, listSent, saveSent } = require('./panel-store');

const panelHtml = fs.readFileSync(path.join(__dirname, 'panel.html'), 'utf8');
const panelPort = Number(process.env.PANEL_PORT || 3000);
const panelHost = process.env.PANEL_HOST || '127.0.0.1';
const panelPassword = process.env.PANEL_PASSWORD || '';
const panelOrigin = `http://127.0.0.1:${panelPort}`;
const panelDisplayUrl = process.env.PANEL_PUBLIC_URL || panelOrigin;

function sendJson(response, statusCode, data) {
  response.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff'
  });
  response.end(JSON.stringify(data));
}

function readJson(request) {
  return new Promise((resolve, reject) => {
    let body = '';
    request.on('data', chunk => {
      body += chunk;
      if (body.length > 8 * 1024 * 1024) {
        reject(new Error('La requête dépasse la taille autorisée.'));
        request.destroy();
      }
    });
    request.on('end', () => {
      try {
        resolve(JSON.parse(body));
      } catch {
        reject(new Error('Données JSON invalides.'));
      }
    });
    request.on('error', reject);
  });
}

function requireUrl(value, label) {
  if (!value) return null;
  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error(`${label} doit être une URL valide.`);
  }
  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw new Error(`${label} doit commencer par http:// ou https://.`);
  }
  return parsed.toString();
}

function resolveMedia(value, label, files) {
  if (!value) return null;
  const dataUrl = /^data:(image\/(?:png|jpeg|gif|webp));base64,([A-Za-z0-9+/]+=*)$/i.exec(value);
  if (dataUrl) {
    const buffer = Buffer.from(dataUrl[2], 'base64');
    if (buffer.length > 6 * 1024 * 1024) throw new Error(`${label} dépasse la limite de 6 Mo.`);
    if (files.length >= 10) throw new Error('Un message peut contenir au maximum 10 images importées.');
    const mimeType = dataUrl[1].toLowerCase();
    const signatures = {
      'image/png': buffer => buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])),
      'image/jpeg': buffer => buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff,
      'image/gif': buffer => ['GIF87a', 'GIF89a'].includes(buffer.toString('ascii', 0, 6)),
      'image/webp': buffer => buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP'
    };
    if (!signatures[mimeType](buffer)) throw new Error(`${label} n’est pas une image ${mimeType.replace('image/', '').toUpperCase()} valide.`);
    const extension = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp' }[mimeType];
    const name = `ldt-image-${files.length + 1}.${extension}`;
    files.push({ attachment: buffer, name });
    return `attachment://${name}`;
  }
  return requireUrl(value, label);
}

function parseLegacyFields(value) {
  return String(value || '').split(/\r?\n/).map(line => line.trim()).filter(Boolean).map(line => {
    const parts = line.split('|').map(part => part.trim());
    const name = parts.shift();
    const inlineValue = parts[parts.length - 1]?.toLowerCase();
    const inline = inlineValue === 'true' || inlineValue === 'oui';
    if (['true', 'false', 'oui', 'non'].includes(inlineValue)) parts.pop();
    return { name, value: parts.join(' | ').trim(), inline };
  });
}

function buildMessage(data) {
  const files = [];
  const sourceEmbeds = Array.isArray(data.embeds) && data.embeds.length
    ? data.embeds
    : [{
        title: data.title,
        description: data.description,
        color: data.color,
        url: data.url,
        author: data.author,
        authorIcon: data.authorIcon,
        footer: data.footer,
        footerIcon: data.footerIcon,
        image: data.image,
        thumbnail: data.thumbnail,
        timestamp: data.timestamp,
        fields: parseLegacyFields(data.fields)
      }];
  if (sourceEmbeds.length > 10) throw new Error('Un message peut contenir au maximum 10 embeds.');

  let totalCharacters = 0;
  const embeds = sourceEmbeds.map((source, index) => {
    const embed = new EmbedBuilder();
    const title = String(source.title || '').trim();
    const description = String(source.description || '').trim();
    const author = String(source.author || '').trim();
    const footer = String(source.footer || '').trim();
    const color = String(source.color || '').replace(/^#/, '');
    const authorIcon = resolveMedia(String(source.authorIcon || '').trim(), 'L’icône de l’auteur', files);
    const footerIcon = resolveMedia(String(source.footerIcon || '').trim(), 'L’icône du footer', files);
    const embedUrl = requireUrl(String(source.url || '').trim(), 'L’URL du titre');
    const image = resolveMedia(String(source.image || '').trim(), 'L’image', files);
    const thumbnail = resolveMedia(String(source.thumbnail || '').trim(), 'La miniature', files);

    if (color && !/^[0-9a-fA-F]{6}$/.test(color)) throw new Error(`La couleur de l’embed ${index + 1} doit être un code hexadécimal sur 6 caractères.`);
    if (authorIcon && !author) throw new Error('Un nom d’auteur est nécessaire avec son icône.');
    if (footerIcon && !footer) throw new Error('Un texte de footer est nécessaire avec son icône.');
    if (title.length > 256) throw new Error('Un titre est limité à 256 caractères.');
    if (description.length > 4096) throw new Error('Une description est limitée à 4096 caractères.');
    if (author.length > 256) throw new Error('Un nom d’auteur est limité à 256 caractères.');
    if (footer.length > 2048) throw new Error('Un footer est limité à 2048 caractères.');

    if (title) embed.setTitle(title);
    if (description) embed.setDescription(description);
    if (color) embed.setColor(parseInt(color, 16));
    if (author) embed.setAuthor({ name: author, ...(authorIcon ? { iconURL: authorIcon } : {}) });
    if (footer) embed.setFooter({ text: footer, ...(footerIcon ? { iconURL: footerIcon } : {}) });
    if (source.timestamp) embed.setTimestamp();
    if (embedUrl) embed.setURL(embedUrl);
    if (image) embed.setImage(image);
    if (thumbnail) embed.setThumbnail(thumbnail);

    const fields = Array.isArray(source.fields) ? source.fields : [];
    if (fields.length > 25) throw new Error('Un embed ne peut pas contenir plus de 25 champs.');
    for (const field of fields) {
      const name = String(field.name || '').trim();
      const value = String(field.value || '').trim();
      if (!name || !value) throw new Error('Chaque champ doit avoir un nom et une valeur.');
      if (name.length > 256 || value.length > 1024) throw new Error('Un nom de champ est limité à 256 caractères et sa valeur à 1024.');
      totalCharacters += name.length + value.length;
    }
    if (fields.length) embed.addFields(fields.map(field => ({
      name: String(field.name).trim(),
      value: String(field.value).trim(),
      inline: Boolean(field.inline)
    })));

    if (!title && !description && !author && !footer && !image && !thumbnail && !fields.length) {
      if (String(data.content || '').trim() && sourceEmbeds.length === 1) return null;
      throw new Error(`Ajoutez au moins un élément visible à l’embed ${index + 1}.`);
    }
    totalCharacters += title.length + description.length + author.length + footer.length;
    return embed;
  }).filter(Boolean);
  if (totalCharacters > 6000) throw new Error('Le contenu total de tous les embeds ne peut pas dépasser 6 000 caractères.');

  const buttonData = Array.isArray(data.buttons)
    ? data.buttons
    : String(data.buttons || '').split(/\r?\n/).map(line => {
        const separator = line.indexOf('|');
        return separator < 1 ? { label: '', url: '' } : { label: line.slice(0, separator).trim(), url: line.slice(separator + 1).trim() };
      }).filter(button => button.label || button.url);
  const buttons = buttonData.map(button => {
    const label = String(button.label || '').trim();
    const url = requireUrl(String(button.url || '').trim(), 'L’URL du bouton');
    if (!label || !url) throw new Error('Chaque bouton doit avoir un texte et une URL.');
    if (label.length > 80) throw new Error('Le texte d’un bouton est limité à 80 caractères.');
    return new ButtonBuilder().setLabel(label).setStyle(ButtonStyle.Link).setURL(url);
  });
  if (buttons.length > 5) throw new Error('Le panneau accepte jusqu’à cinq boutons.');
  const components = buttons.length ? [new ActionRowBuilder().addComponents(buttons)] : [];
  const userId = String(data.userId || '').trim();
  const roleId = String(data.roleId || '').trim();
  if (userId && !/^\d{17,20}$/.test(userId)) throw new Error('L’ID utilisateur doit être un ID Discord valide.');
  if (roleId && !/^\d{17,20}$/.test(roleId)) throw new Error('L’ID de rôle doit être un ID Discord valide.');
  const messageContent = String(data.content || '').trim();
  if (messageContent.length > 2000) throw new Error('Le contenu du message est limité à 2 000 caractères.');
  const content = [messageContent, userId ? `<@${userId}>` : '', roleId ? `<@&${roleId}>` : ''].filter(Boolean).join('\n');
  if (content.length > 2000) throw new Error('Le contenu du message, mentions comprises, est limité à 2 000 caractères.');
  if (!embeds.length && !content) throw new Error('Ajoutez du contenu ou au moins un embed.');

  return {
    ...(content ? { content, allowedMentions: { users: userId ? [userId] : [], roles: roleId ? [roleId] : [] } } : {}),
    embeds,
    components,
    files
  };
}

function createSentRecord(data, builtMessage, sentMessage, channel, guildId) {
  const attachments = sentMessage.attachments
    ? [...sentMessage.attachments.values()]
    : Array.isArray(sentMessage.attachments) ? sentMessage.attachments : [];
  const attachmentUrls = new Map(attachments.map(file => [file.name || file.filename, file.url]));
  const savedEmbeds = Array.isArray(data.embeds) && data.embeds.length
    ? structuredClone(data.embeds)
    : [{
        title: data.title,
        description: data.description,
        color: data.color,
        url: data.url,
        author: data.author,
        authorIcon: data.authorIcon,
        footer: data.footer,
        footerIcon: data.footerIcon,
        image: data.image,
        thumbnail: data.thumbnail,
        timestamp: data.timestamp,
        fields: parseLegacyFields(data.fields)
      }];
  let fileIndex = 0;
  for (const embed of savedEmbeds) {
    for (const key of ['authorIcon', 'footerIcon', 'image', 'thumbnail']) {
      if (typeof embed[key] !== 'string' || !embed[key].startsWith('data:image/')) continue;
      const file = builtMessage.files[fileIndex++];
      embed[key] = file ? attachmentUrls.get(file.name) || '' : '';
    }
  }
  const buttons = Array.isArray(data.buttons)
    ? structuredClone(data.buttons)
    : String(data.buttons || '').split(/\r?\n/).map(line => {
        const separator = line.indexOf('|');
        return separator < 1 ? null : { label: line.slice(0, separator).trim(), url: line.slice(separator + 1).trim() };
      }).filter(Boolean);
  const now = new Date().toISOString();
  return {
    messageId: sentMessage.id,
    channelId: channel.id,
    channelName: channel.name,
    guildId: guildId || channel.guildId || channel.guild?.id || null,
    url: sentMessage.url || `https://discord.com/channels/${guildId || channel.guildId}/${channel.id}/${sentMessage.id}`,
    createdAt: now,
    updatedAt: now,
    draft: {
      channelId: channel.id,
      content: String(data.content || ''),
      userId: String(data.userId || ''),
      roleId: String(data.roleId || ''),
      embeds: savedEmbeds,
      buttons
    }
  };
}

function isAuthorized(request) {
  const requestOrigin = request.headers['x-forwarded-proto'] === 'https' ? 'https' : 'http';
  if (request.headers.origin && request.headers.origin !== `${requestOrigin}://${request.headers.host}`) return false;
  if (!panelPassword) return true;

  const [scheme, encodedCredentials] = String(request.headers.authorization || '').split(' ');
  if (scheme !== 'Basic' || !encodedCredentials) return false;

  const suppliedCredentials = Buffer.from(encodedCredentials, 'base64');
  const expectedCredentials = Buffer.from(`ldt:${panelPassword}`);
  if (suppliedCredentials.length !== expectedCredentials.length
    || !timingSafeEqual(suppliedCredentials, expectedCredentials)) {
    return false;
  }

  return true;
}

function startLocalPanel(client) {
  if (!Number.isInteger(panelPort) || panelPort < 1 || panelPort > 65535) {
    throw new Error('PANEL_PORT doit être un port compris entre 1 et 65535.');
  }
  if (!['127.0.0.1', '::1', 'localhost'].includes(panelHost) && !panelPassword) {
    throw new Error('Définissez PANEL_PASSWORD avant d’exposer le panneau hors de la machine locale.');
  }

  const server = http.createServer(async (request, response) => {
    const requestUrl = new URL(request.url, panelOrigin);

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
      const guilds = client.guilds.cache.map(guild => ({
        id: guild.id,
        name: guild.name,
        channels: guild.channels.cache
          .filter(channel => [ChannelType.GuildText, ChannelType.GuildAnnouncement].includes(channel.type))
          .map(channel => ({ id: channel.id, name: channel.name }))
      }));
      sendJson(response, 200, { guilds });
      return;
    }

    if (request.method === 'GET' && requestUrl.pathname === '/api/emojis') {
      const emojis = client.emojis.cache.map(emoji => ({
        id: emoji.id,
        name: emoji.name,
        animated: emoji.animated,
        guildId: emoji.guild?.id || null,
        guildName: emoji.guild?.name || null,
        url: emoji.imageURL({ extension: emoji.animated ? 'gif' : 'png', size: 64 })
      }));
      const primaryGuild = client.guilds.cache.get(process.env.GUILD_ID);
      sendJson(response, 200, {
        primaryGuildId: primaryGuild?.id || null,
        primaryGuildName: primaryGuild?.name || null,
        emojis
      });
      return;
    }

    if (request.method === 'GET' && requestUrl.pathname === '/api/bot') {
      sendJson(response, 200, {
        name: client.user?.globalName || client.user?.username || 'Bot Discord',
        avatar: client.user?.displayAvatarURL({ size: 128 }) || null
      });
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
        const channel = client.channels.cache.get(String(data.channelId || ''));
        if (!channel || ![ChannelType.GuildText, ChannelType.GuildAnnouncement].includes(channel.type)) {
          sendJson(response, 400, { error: 'Sélectionnez un salon texte valide.' });
          return;
        }
        const builtMessage = buildMessage(data);
        const message = await channel.send(builtMessage);
        try {
          saveSent(createSentRecord(data, builtMessage, message, channel, channel.guildId));
        } catch (error) {
          sendJson(response, 507, { error: `Message envoyé (ID ${message.id}), mais l’archive n’a pas pu être enregistrée : ${error.message}` });
          return;
        }
        sendJson(response, 200, { message: `Message envoyé dans #${channel.name} · ID ${message.id}.`, id: message.id, url: message.url });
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
        if (!record) {
          sendJson(response, 404, { error: 'Ce message ne figure pas dans l’historique du Studio.' });
          return;
        }
        if (String(data.channelId || '') !== record.channelId) {
          sendJson(response, 400, { error: 'Le salon du message archivé ne peut pas être remplacé.' });
          return;
        }
        const channel = client.channels.cache.get(record.channelId);
        if (!channel || ![ChannelType.GuildText, ChannelType.GuildAnnouncement].includes(channel.type)) {
          sendJson(response, 404, { error: 'Le salon du message archivé est indisponible.' });
          return;
        }
        const message = await channel.messages.fetch(messageId);
        if (!client.user || message.author.id !== client.user.id) {
          sendJson(response, 403, { error: 'Le bot ne peut modifier que ses propres messages.' });
          return;
        }
        const builtMessage = buildMessage(data);
        builtMessage.attachments = [...message.attachments.values()].map(file => ({
          id: file.id,
          filename: file.name,
          description: file.description || undefined
        }));
        const updatedMessage = await message.edit(builtMessage);
        try {
          const updatedRecord = createSentRecord(data, builtMessage, updatedMessage, channel, record.guildId);
          updatedRecord.createdAt = record.createdAt;
          saveSent(updatedRecord);
        } catch (error) {
          sendJson(response, 507, { error: `Message modifié (ID ${messageId}), mais l’archive n’a pas pu être mise à jour : ${error.message}` });
          return;
        }
        sendJson(response, 200, { message: `Message Discord ${messageId} modifié.`, id: messageId, url: updatedMessage.url });
      } catch (error) {
        sendJson(response, 400, { error: error.message || 'Impossible de modifier ce message Discord.' });
      }
      return;
    }

    sendJson(response, 404, { error: 'Route introuvable.' });
  });

  server.on('error', error => {
    console.error('Erreur du panneau local :', error.message);
  });
  server.listen(panelPort, panelHost, () => {
    if (['127.0.0.1', '::1', 'localhost'].includes(panelHost)) {
      console.log(`Panneau de création d’embeds : ${panelDisplayUrl}`);
    } else {
      console.log(`Panneau d’embeds à l’écoute sur ${panelHost}:${panelPort} (authentification activée).`);
    }
  });
  return server;
}

module.exports = { startLocalPanel, buildMessage, createSentRecord, isAuthorized, readJson, sendJson, panelHtml };
