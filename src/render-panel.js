require('dotenv').config();
const http = require('node:http');
const { REST, Routes, ChannelType } = require('discord.js');
const { buildMessage, isAuthorized, readJson, sendJson, panelHtml } = require('./local-panel');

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
        }
      });
      sendJson(response, 200, {
        message: `Embed envoyé dans #${channel.name}.`,
        url: `https://discord.com/channels/${guildId}/${channelId}/${sentMessage.id}`
      });
    } catch (error) {
      sendJson(response, 400, { error: error.message || 'Impossible d’envoyer cet embed.' });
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