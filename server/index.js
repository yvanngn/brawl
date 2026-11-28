// Serveur HTTP (fichiers statiques) + WebSocket (matchmaking et matchs).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { Match } from './match.js';
import { BRAWLERS, TEAM_SIZE, LOBBY_WAIT, NAME_MAX, MAX_LEVEL } from '../shared/config.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = process.env.PORT || 3000;
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
};

// Routes statiques : /shared (règles communes), /three (bibliothèque 3D), le reste dans /public
function serveFile(res, file) {
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404); return res.end('Not found'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(data);
  });
}

const server = http.createServer((req, res) => {
  const urlPath = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  let file;
  if (urlPath === '/' || urlPath === '') file = path.join(ROOT, 'public', 'index.html');
  else if (urlPath.startsWith('/shared/')) file = path.join(ROOT, urlPath);
  else if (urlPath.startsWith('/three/')) file = path.join(ROOT, 'node_modules', 'three', 'build', urlPath.slice(7));
  else file = path.join(ROOT, 'public', urlPath);
  // protection contre le parcours de répertoires
  const allowed = [path.join(ROOT, 'public'), path.join(ROOT, 'shared'), path.join(ROOT, 'node_modules', 'three', 'build')];
  if (!allowed.some((dir) => file.startsWith(dir + path.sep)) && file !== path.join(ROOT, 'public', 'index.html')) {
    res.writeHead(403); return res.end('Forbidden');
  }
  serveFile(res, file);
});

const wss = new WebSocketServer({ server, maxPayload: 4096 });

let queue = [];            // joueurs en attente : { ws, name, brawler, level, bots }
let lobbyTimer = null;
let matchSeq = 1;
const matches = new Set();

const send = (ws, obj) => { if (ws.readyState === 1) ws.send(JSON.stringify(obj)); };

function sanitize(msg) {
  const name = String(msg.name || '').replace(/[<>&"'`]/g, '').trim().slice(0, NAME_MAX) || 'Joueur';
  const brawler = BRAWLERS[msg.brawler] ? msg.brawler : 'colto';
  const level = Math.min(MAX_LEVEL, Math.max(1, parseInt(msg.level, 10) || 1));
  return { name, brawler, level };
}

function broadcastQueue() {
  queue.forEach((q, i) => send(q.ws, { t: 'queued', count: queue.length, need: TEAM_SIZE * 2, position: i + 1, botsOk: q.bots }));
}

function startMatch(humans) {
  const id = matchSeq++;
  const humanEntries = humans.map((q) => ({ name: q.name, brawler: q.brawler, level: q.level, ws: q.ws, send: (o) => send(q.ws, o) }));
  const match = new Match(id, humanEntries, (m) => endMatch(m));
  matches.add(match);
  for (const p of match.players.values()) {
    if (p.ws) p.ws.playerId = p.id;
  }
  for (const h of humans) {
    h.ws.match = match;
    send(h.ws, { t: 'matchStart', matchId: id, mode: 'Razzia de gemmes', teamSize: TEAM_SIZE, you: h.ws.playerId });
  }
}

function endMatch(match) {
  if (!matches.has(match)) return;
  matches.delete(match);
  for (const c of wss.clients) if (c.match === match) c.match = null;
  match.stop();
}

function tryLobby() {
  if (queue.length >= TEAM_SIZE * 2) {
    const humans = queue.splice(0, TEAM_SIZE * 2);
    clearLobby();
    startMatch(humans);
    broadcastQueue();
    return;
  }
  if (queue.length > 0 && !lobbyTimer && queue.some((q) => q.bots)) {
    lobbyTimer = setTimeout(() => {
      lobbyTimer = null;
      if (queue.some((q) => q.bots) && queue.length > 0) {
        const humans = queue.splice(0, TEAM_SIZE * 2);
        startMatch(humans);
        broadcastQueue();
      }
    }, LOBBY_WAIT * 1000);
  }
  broadcastQueue();
}

function clearLobby() {
  if (lobbyTimer) { clearTimeout(lobbyTimer); lobbyTimer = null; }
}

wss.on('connection', (ws) => {
  ws.match = null;
  ws.on('message', (raw) => {
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }
    if (!msg || typeof msg.t !== 'string') return;

    switch (msg.t) {
      case 'queue': {
        if (ws.match || queue.some((q) => q.ws === ws)) return;
        const info = sanitize(msg);
        queue.push({ ws, ...info, bots: !!msg.bots });
        tryLobby();
        break;
      }
      case 'botsNow': {
        if (ws.match || queue.some((q) => q.ws === ws)) return;
        const info = sanitize(msg);
        startMatch([{ ws, ...info }]);
        break;
      }
      case 'cancel': {
        queue = queue.filter((q) => q.ws !== ws);
        if (queue.length === 0) clearLobby();
        broadcastQueue();
        break;
      }
      case 'input': { if (ws.match) ws.match.onInput(findMe(ws), msg); break; }
      case 'fire': { if (ws.match) ws.match.onFire(findMe(ws), msg); break; }
      case 'special': { if (ws.match) ws.match.onSpecial(findMe(ws), msg); break; }
    }
  });

  ws.on('close', () => {
    queue = queue.filter((q) => q.ws !== ws);
    if (queue.length === 0) clearLobby();
    broadcastQueue();
    if (ws.match) {
      const m = ws.match;
      const me = findMe(ws);
      if (me) m.replaceWithBot(me.id);
      ws.match = null;
      if (m.humanCount() === 0) endMatch(m);
    }
  });
});

// Retrouve le personnage d'un socket dans son match
function findMe(ws) {
  if (!ws.match || ws.playerId === undefined) return null;
  return ws.match.players.get(ws.playerId) || null;
}

server.listen(PORT, () => {
  console.log(`Brawl FPS prêt sur http://localhost:${PORT}`);
});
