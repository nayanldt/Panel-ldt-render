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

const panelHtml = fs.readFileSync(path.join(__dirname, 'panel.html'), 'utf8');
const panelPort = Number(process.env.PANEL_PORT || 3000);
const panelHost = process.env.PANEL_HOST || '127.0.0.1';
const panelPassword = process.env.PANEL_PASSWORD || '';
const panelOrigin = `http://127.0.0.1:${panelPort}`;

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
      if (body.length > 65536) {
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

function buildMessage(data) {
  const embed = new EmbedBuilder();
  const title = String(data.title || '').trim();
  const description = String(data.description || '').trim();
  const author = String(data.author || '').trim();
  const footer = String(data.footer || '').trim();
  const color = String(data.color || '').replace(/^#/, '');
  const authorIcon = requireUrl(String(data.authorIcon || '').trim(), 'L’icône de l’auteur');
  const footerIcon = requireUrl(String(data.footerIcon || '').trim(), 'L’icône du footer');
  const embedUrl = requireUrl(String(data.url || '').trim(), 'L’URL du titre');
  const image = requireUrl(String(data.image || '').trim(), 'L’image');
  const thumbnail = requireUrl(String(data.thumbnail || '').trim(), 'La miniature');

  if (color && !/^[0-9a-fA-F]{6}$/.test(color)) {
    throw new Error('La couleur doit être un code hexadécimal sur 6 caractères.');
  }
  if (authorIcon && !author) throw new Error('Un nom d’auteur est nécessaire avec son icône.');
  if (footerIcon && !footer) throw new Error('Un texte de footer est nécessaire avec son icône.');
  if (title.length > 256) throw new Error('Le titre est limité à 256 caractères.');
  if (description.length > 4096) throw new Error('La description est limitée à 4096 caractères.');
  if (author.length > 256) throw new Error('Le nom d’auteur est limité à 256 caractères.');
  if (footer.length > 2048) throw new Error('Le footer est limité à 2048 caractères.');

  if (title) embed.setTitle(title);
  if (description) embed.setDescription(description);
  if (color) embed.setColor(parseInt(color, 16));
  if (author) embed.setAuthor({ name: author, ...(authorIcon ? { iconURL: authorIcon } : {}) });
  if (footer) embed.setFooter({ text: footer, ...(footerIcon ? { iconURL: footerIcon } : {}) });
  if (data.timestamp) embed.setTimestamp();
  if (embedUrl) embed.setURL(embedUrl);
  if (image) embed.setImage(image);
  if (thumbnail) embed.setThumbnail(thumbnail);

  const fields = String(data.fields || '').split(/\r?\n/).map(line => line.trim()).filter(Boolean).map(line => {
    const parts = line.split('|').map(part => part.trim());
    const name = parts.shift();
    const inlineValue = parts[parts.length - 1]?.toLowerCase();
    const inline = inlineValue === 'true' || inlineValue === 'oui';
    if (['true', 'false', 'oui', 'non'].includes(inlineValue)) parts.pop();
    const value = parts.join(' | ').trim();
    if (!name || !value) throw new Error('Chaque champ doit suivre le format Nom | Valeur | inline.');
    if (name.length > 256 || value.length > 1024) throw new Error('Un nom de champ est limité à 256 caractères et sa valeur à 1024.');
    return { name, value, inline };
  });
  if (fields.length > 25) throw new Error('Un embed ne peut pas contenir plus de 25 champs.');
  if (fields.length) embed.addFields(fields);

  const buttons = String(data.buttons || '').split(/\r?\n/).map(line => line.trim()).filter(Boolean).map(line => {
    const separator = line.indexOf('|');
    if (separator < 1) throw new Error('Chaque bouton doit suivre le format Texte | URL.');
    const label = line.slice(0, separator).trim();
    const url = requireUrl(line.slice(separator + 1).trim(), 'L’URL du bouton');
    if (!label || !url) throw new Error('Chaque bouton doit avoir un texte et une URL.');
    if (label.length > 80) throw new Error('Le texte d’un bouton est limité à 80 caractères.');
    return new ButtonBuilder().setLabel(label).setStyle(ButtonStyle.Link).setURL(url);
  });
  if (buttons.length > 5) throw new Error('Le panneau accepte jusqu’à cinq boutons.');

  if (!title && !description && !author && !footer && !image && !thumbnail && !fields.length) {
    throw new Error('Ajoutez au moins un élément visible à l’embed.');
  }

  const components = buttons.length ? [new ActionRowBuilder().addComponents(buttons)] : [];
  const userId = String(data.userId || '').trim();
  const roleId = String(data.roleId || '').trim();
  if (userId && !/^\d{17,20}$/.test(userId)) throw new Error('L’ID utilisateur doit être un ID Discord valide.');
  if (roleId && !/^\d{17,20}$/.test(roleId)) throw new Error('L’ID de rôle doit être un ID Discord valide.');
  const content = [userId ? `<@${userId}>` : '', roleId ? `<@&${roleId}>` : ''].filter(Boolean).join(' ');

  return {
    ...(content ? { content, allowedMentions: { users: userId ? [userId] : [], roles: roleId ? [roleId] : [] } } : {}),
    embeds: [embed],
    components
  };
}

function isAuthorized(request) {
  if (!panelPassword) return true;

  const [scheme, encodedCredentials] = String(request.headers.authorization || '').split(' ');
  if (scheme !== 'Basic' || !encodedCredentials) return false;

  const suppliedCredentials = Buffer.from(encodedCredentials, 'base64');
  const expectedCredentials = Buffer.from(`ldt:${panelPassword}`);
  if (suppliedCredentials.length !== expectedCredentials.length
    || !timingSafeEqual(suppliedCredentials, expectedCredentials)) {
    return false;
  }

  const requestOrigin = request.headers['x-forwarded-proto'] === 'https' ? 'https' : 'http';
  return !request.headers.origin || request.headers.origin === `${requestOrigin}://${request.headers.host}`;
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

    if (request.method === 'POST' && requestUrl.pathname === '/api/send') {
      try {
        const data = await readJson(request);
        const channel = client.channels.cache.get(String(data.channelId || ''));
        if (!channel || ![ChannelType.GuildText, ChannelType.GuildAnnouncement].includes(channel.type)) {
          sendJson(response, 400, { error: 'Sélectionnez un salon texte valide.' });
          return;
        }
        const message = await channel.send(buildMessage(data));
        sendJson(response, 200, { message: `Embed envoyé dans #${channel.name}.`, url: message.url });
      } catch (error) {
        sendJson(response, 400, { error: error.message || 'Impossible d’envoyer cet embed.' });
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
      console.log(`Panneau de création d’embeds : ${panelOrigin}`);
    } else {
      console.log(`Panneau d’embeds à l’écoute sur ${panelHost}:${panelPort} (authentification activée).`);
    }
  });
  return server;
}

module.exports = { startLocalPanel, buildMessage, isAuthorized, readJson, sendJson, panelHtml };