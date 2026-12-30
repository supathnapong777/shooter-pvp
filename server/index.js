import express from 'express';
import http from 'http';
import path from 'path';
import os from 'os';
import { fileURLToPath } from 'url';
import { WebSocketServer } from 'ws';
import { GameServer } from './GameServer.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const app = express();
const server = http.createServer(app);
const wss = new WebSocketServer({ server });

// Serve client assets, shared ES modules, and local Three.js ESM bundle
app.use(express.static(path.join(ROOT_DIR, 'client')));
app.use('/shared', express.static(path.join(ROOT_DIR, 'shared')));
app.use('/vendor/three', express.static(path.join(ROOT_DIR, 'node_modules', 'three', 'build')));

app.get('/api/status', (_req, res) => {
  res.json({
    ok: true,
    mode: game.mode,
    players: game.players.size,
    humans: game.sockets.size,
    matchState: game.matchState,
    scores: game.scores,
  });
});

const game = new GameServer();

wss.on('connection', (ws) => {
  let playerId = null;

  ws.on('message', (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw.toString());
    } catch {
      return;
    }

    if (msg.type === 'join' && !playerId) {
      playerId = game.addHumanPlayer(ws, msg);
      return;
    }

    if (playerId) {
      game.handleMessage(playerId, msg);
    }
  });

  ws.on('close', () => {
    if (playerId) {
      game.removeHumanPlayer(playerId);
      playerId = null;
    }
  });

  ws.on('error', () => {
    if (playerId) {
      game.removeHumanPlayer(playerId);
      playerId = null;
    }
  });
});

const PORT = Number(process.env.PORT || 3000);
server.listen(PORT, '0.0.0.0', () => {
  console.log(`\n==================================================`);
  console.log(`  STRIKE PROTOCOL // 3D MILITARY PvP FPS SERVER`);
  console.log(`==================================================`);
  console.log(`  Local:   http://localhost:${PORT}`);
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) {
        console.log(`  LAN PvP: http://${net.address}:${PORT}`);
      }
    }
  }
  console.log(`==================================================\n`);
});
