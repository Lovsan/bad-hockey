// Node.js/Express server for Bad Hockey Multiplayer
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');
const axios = require('axios');
let webhookConfig = {
  url: 'https://discordapp.com/api/webhooks/1426905669461741619/d-2ffYUIziYFcc5GSVIz95MUfmetpvDwb47_rvtNyr1xT9QCFK31w0HA8rSY4MfeiXwG',
  channelId: '1336113275959513129'
};

function sendWebhook(eventType, payload, socket) {
  // Discord expects a JSON with a 'content' field for simple messages.
  const content = `[${eventType}] ${JSON.stringify(payload || {})}`.slice(0, 1800);
  require('axios').post(webhookConfig.url, { content })
    .then(() => {
      console.log(`Webhook sent: ${eventType}`);
      if (socket) socket.emit('webhook_status', { event: eventType, status: 'success' });
    })
    .catch(err => {
      console.error('Webhook error:', err.message);
      if (socket) socket.emit('webhook_status', { event: eventType, status: 'error', error: err.message });
    });
}

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static(path.join(__dirname)));

app.get('/api/webhook-config', (req, res) => {
  res.json({ url: webhookConfig.url, channelId: webhookConfig.channelId });
});

app.post('/api/webhook-config', express.json(), (req, res) => {
  webhookConfig.url = req.body.url;
  webhookConfig.channelId = req.body.channelId;
  res.json({ message: 'Webhook config updated!' });
});

const games = {};
const usernames = new Map(); // socket.id -> username

io.on('connection', (socket) => {
  console.log('A user connected:', socket.id);
  sendWebhook('user_connected', { userId: socket.id }, socket);

  socket.on('set_username', ({ username }) => {
    const clean = String(username||'').trim().slice(0,16);
    usernames.set(socket.id, clean || `Player-${socket.id.slice(0,4)}`);
    io.to(socket.id).emit('system', { message: `You are now known as ${usernames.get(socket.id)}` });
  });

  socket.on('chat', (msg) => {
    const name = usernames.get(socket.id) || `Player-${socket.id.slice(0,4)}`;
    const formatted = `${name}: ${msg}`;
    io.emit('chat', formatted);
    sendWebhook('chat_message', { userId: socket.id, message: formatted }, socket);
  });

  socket.on('new_game', (data) => {
    sendWebhook('new_game', { userId: socket.id, ...data }, socket);
  });

  socket.on('goal_scored', (data) => {
    sendWebhook('goal_scored', { userId: socket.id, ...data }, socket);
  });

  socket.on('game_end', (data) => {
    sendWebhook('game_end', { userId: socket.id, ...data }, socket);
  });

  socket.on('disconnect', () => {
    console.log('User disconnected:', socket.id);
    usernames.delete(socket.id);
    sendWebhook('user_disconnected', { userId: socket.id }, socket);
  });

  socket.on('create_game', (data, cb) => {
    const code = Math.random().toString(36).substr(2, 6).toUpperCase();
    games[code] = { players: [socket.id] };
    socket.join(code);
    cb(code);
    sendWebhook('new_game', { code, userId: socket.id });
  });

  socket.on('join_game', ({ code }, cb) => {
    if (games[code] && games[code].players.length < 2) {
      games[code].players.push(socket.id);
      socket.join(code);
      cb(true);
      sendWebhook('player_joined', { code, userId: socket.id });
    } else {
      cb(false);
    }
  });

  socket.on('player_move', ({ code, index, x, y }) => {
    socket.to(code).emit('player_move', { index, x, y });
  });

  socket.on('puck_update', ({ code, x, y }) => {
    socket.to(code).emit('puck_update', { x, y });
  });

  socket.on('player_ready', ({ code, index }) => {
    io.to(code).emit('player_ready', { index });
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});

// Minimal login endpoints (stateless for now)
app.post('/api/login', express.json(), (req, res) => {
  const name = String(req.body?.username || '').trim().slice(0,16);
  if (!name) return res.status(400).json({ error: 'Invalid name' });
  // In a real app, enforce uniqueness and persist. Here we accept any non-empty name.
  res.json({ username: name });
});
app.post('/api/logout', (req, res) => {
  res.json({ ok: true });
});

// Webhook test endpoint
app.post('/api/webhook-test', express.json(), async (req, res) => {
  try {
    const message = String(req.body?.message || 'Test webhook from Bad Hockey').slice(0, 1800);
    await axios.post(webhookConfig.url, { content: message });
    res.json({ ok: true, sent: message });
  } catch (e) {
    res.status(500).json({ ok: false, error: e.message });
  }
});
