import crypto from 'node:crypto';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { createRoomStore } from './lib/rooms.js';
import { clampPosition, expectedPosition, isValidRoomId, verifyHostKey } from './lib/sync.js';
import { transcodeToHls } from './lib/transcode.js';
import { startQuickTunnel } from './lib/tunnel.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_MEDIA_DIR = path.join(__dirname, 'media');
const DEFAULT_CLIENT_DIST = path.resolve(__dirname, '..', 'client', 'dist');
const DEFAULT_MAX_UPLOAD_BYTES = 20 * 1024 * 1024 * 1024; // 20 GB

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.json': 'application/json; charset=utf-8',
  '.m3u8': 'application/vnd.apple.mpegurl',
  '.ts': 'video/mp2t',
};

function sendJson(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(body));
}

function safeResolveUnder(baseDir, relPath) {
  const resolvedBase = path.resolve(baseDir);
  const resolvedTarget = path.resolve(resolvedBase, relPath);
  if (resolvedTarget !== resolvedBase && !resolvedTarget.startsWith(resolvedBase + path.sep)) {
    return null;
  }
  return resolvedTarget;
}

export function createWatchPartyServer({
  mediaDir = DEFAULT_MEDIA_DIR,
  clientDistDir = DEFAULT_CLIENT_DIST,
  maxUploadBytes = Number(process.env.MAX_UPLOAD_BYTES || DEFAULT_MAX_UPLOAD_BYTES),
  bufferingTimeoutMs = 20_000,
  transcoder = transcodeToHls,
  shareOrigin: initialShareOrigin = process.env.PUBLIC_URL || null,
} = {}) {
  const store = createRoomStore({ mediaDir, bufferingTimeoutMs });
  let shareOrigin = initialShareOrigin;

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
      const pathname = decodeURIComponent(url.pathname);

      if (req.method === 'GET' && pathname === '/api/config') {
        return sendJson(res, 200, { shareOrigin });
      }

      if (req.method === 'POST' && pathname === '/api/rooms') {
        const created = store.createRoom();
        return sendJson(res, 201, created);
      }

      if (req.method === 'POST' && pathname.startsWith('/upload/')) {
        const roomId = pathname.slice('/upload/'.length);
        if (!isValidRoomId(roomId)) {
          return sendJson(res, 400, { error: 'bad_room' });
        }

        const room = store.getOrCreateRoom(roomId);
        const hostKey = req.headers['x-host-key'];
        if (!room.hostKeyHash || !verifyHostKey(hostKey, room.hostKeyHash)) {
          return sendJson(res, 403, { error: 'forbidden' });
        }

        const contentType = String(req.headers['content-type'] || '').toLowerCase();
        if (!contentType.startsWith('video/')) {
          return sendJson(res, 400, { error: 'not_video' });
        }

        const contentLength = Number(req.headers['content-length']);
        if (Number.isFinite(contentLength) && contentLength > maxUploadBytes) {
          return sendJson(res, 413, { error: 'too_large' });
        }

        const roomDir = safeResolveUnder(mediaDir, roomId);
        if (!roomDir) return sendJson(res, 400, { error: 'bad_room' });

        await fsp.rm(roomDir, { recursive: true, force: true });
        await fsp.mkdir(roomDir, { recursive: true });

        store.clearAllBuffering(room);
        room.state.playing = false;
        room.state.position = 0;
        room.state.status = 'uploading';
        room.state.updatedAt = Date.now();
        store.broadcastState(room);

        const sourcePath = path.join(roomDir, 'source.tmp');
        const outStream = fs.createWriteStream(sourcePath);
        let received = 0;
        let failed = false;

        const failUpload = async (status, code) => {
          if (failed) return;
          failed = true;
          req.unpipe(outStream);
          outStream.destroy();
          await fsp.rm(sourcePath, { force: true }).catch(() => {});
          room.state.status = 'error';
          room.state.updatedAt = Date.now();
          store.broadcastState(room);
          console.log(`[upload] room=${roomId} status=error code=${code}`);
          if (!res.headersSent) {
            sendJson(res, status, { error: code });
          }
        };

        req.on('data', (chunk) => {
          received += chunk.length;
          if (received > maxUploadBytes) {
            failUpload(413, 'too_large');
          }
        });

        req.on('aborted', () => failUpload(400, 'server_error'));
        req.on('error', () => failUpload(500, 'server_error'));
        outStream.on('error', () => failUpload(500, 'server_error'));

        req.pipe(outStream);

        outStream.on('finish', () => {
          if (failed) return;
          console.log(`[upload] room=${roomId} bytes=${received} status=processing`);
          room.state.status = 'processing';
          room.state.updatedAt = Date.now();
          store.broadcastState(room);
          sendJson(res, 202, { ok: true });

          transcoder(sourcePath, roomDir, (ok, detail) => {
            if (ok) {
              room.state.status = 'ready';
              room.state.playing = false;
              room.state.position = 0;
              room.state.held = false;
              room.state.holdCount = 0;
              room.state.updatedAt = Date.now();
              console.log(`[transcode] room=${roomId} status=ready`);
            } else {
              room.state.status = 'error';
              room.state.updatedAt = Date.now();
              console.log(`[transcode] room=${roomId} status=error detail=${detail || 'unknown'}`);
            }
            store.broadcastState(room);
          });
        });
        return;
      }

      if (req.method === 'GET' && pathname.startsWith('/media/')) {
        const rest = pathname.slice('/media/'.length);
        const slashIdx = rest.indexOf('/');
        if (slashIdx <= 0) return sendJson(res, 404, { error: 'not_found' });

        const roomId = rest.slice(0, slashIdx);
        const fileRel = rest.slice(slashIdx + 1);
        if (!isValidRoomId(roomId) || !fileRel) {
          return sendJson(res, 400, { error: 'bad_room' });
        }

        const roomDir = safeResolveUnder(mediaDir, roomId);
        const filePath = roomDir ? safeResolveUnder(roomDir, fileRel) : null;
        if (!filePath) return sendJson(res, 403, { error: 'forbidden' });

        const stat = await fsp.stat(filePath).catch(() => null);
        if (!stat || !stat.isFile()) {
          return sendJson(res, 404, { error: 'not_found' });
        }

        const ext = path.extname(filePath).toLowerCase();
        const headers = {
          'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
          'Content-Length': stat.size,
        };
        if (ext === '.m3u8') {
          headers['Cache-Control'] = 'no-cache';
        } else if (ext === '.ts') {
          headers['Cache-Control'] = 'public, max-age=3600';
        }
        res.writeHead(200, headers);
        fs.createReadStream(filePath).pipe(res);
        return;
      }

      if (req.method === 'GET') {
        const rel = pathname === '/' ? 'index.html' : pathname.replace(/^\/+/, '');
        let target = safeResolveUnder(clientDistDir, rel);
        let stat = target ? await fsp.stat(target).catch(() => null) : null;

        if (!stat || !stat.isFile()) {
          target = safeResolveUnder(clientDistDir, 'index.html');
          stat = target ? await fsp.stat(target).catch(() => null) : null;
        }

        if (!stat || !stat.isFile()) {
          res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
          res.end('Client build not found. Run `npm run build` in client/.');
          return;
        }

        const ext = path.extname(target).toLowerCase();
        res.writeHead(200, {
          'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
          'Content-Length': stat.size,
        });
        fs.createReadStream(target).pipe(res);
        return;
      }

      sendJson(res, 404, { error: 'not_found' });
    } catch (err) {
      console.error('[http] error:', err.message);
      if (!res.headersSent) {
        sendJson(res, 500, { error: 'server_error' });
      }
    }
  });

  const wss = new WebSocketServer({
    server,
    path: '/ws',
    maxPayload: 16 * 1024,
  });

  wss.on('connection', (ws) => {
    const clientId = crypto.randomUUID();
    let joinedRoom = null;
    let clientHostKey = null;
    const controlTimestamps = [];

    const checkRateLimit = () => {
      const now = Date.now();
      while (controlTimestamps.length > 0 && now - controlTimestamps[0] > 2000) {
        controlTimestamps.shift();
      }
      if (controlTimestamps.length >= 10) return false;
      controlTimestamps.push(now);
      return true;
    };

    ws.on('message', (raw) => {
      let msg;
      try {
        msg = JSON.parse(raw.toString());
      } catch {
        return;
      }
      if (!msg || typeof msg.type !== 'string') return;

      if (!joinedRoom) {
        if (msg.type !== 'join' || !isValidRoomId(msg.room)) return;
        const room = store.getOrCreateRoom(msg.room);
        joinedRoom = room;
        if (typeof msg.hostKey === 'string') clientHostKey = msg.hostKey;
        room.clients.add(ws);
        console.log(`[ws] join room=${room.id} viewers=${room.clients.size}`);
        store.broadcastState(room);
        return;
      }

      if (msg.type === 'ping') {
        ws.send(JSON.stringify({ type: 'pong', t: msg.t, server: Date.now() }));
        return;
      }

      if (msg.type === 'buffering') {
        if (store.setClientBuffering(joinedRoom, clientId, Boolean(msg.value))) {
          store.broadcastState(joinedRoom);
        }
        return;
      }

      if (!['play', 'pause', 'seek', 'lock'].includes(msg.type)) {
        return;
      }

      if (!checkRateLimit()) {
        ws.send(JSON.stringify({ type: 'error', code: 'rate_limited' }));
        return;
      }

      const providedKey = typeof msg.hostKey === 'string' ? msg.hostKey : clientHostKey;
      const isHost = Boolean(joinedRoom.hostKeyHash && verifyHostKey(providedKey, joinedRoom.hostKeyHash));

      if (msg.type === 'lock') {
        if (!isHost) {
          ws.send(JSON.stringify({ type: 'error', code: 'forbidden' }));
          return;
        }
        joinedRoom.state.locked = Boolean(msg.value);
        store.broadcastState(joinedRoom);
        return;
      }

      if (joinedRoom.state.locked && !isHost) {
        ws.send(JSON.stringify({ type: 'error', code: 'forbidden' }));
        return;
      }

      const now = Date.now();
      const pos = clampPosition(msg.position, expectedPosition(joinedRoom.state, now));

      if (msg.type === 'play') {
        joinedRoom.state.playing = true;
        joinedRoom.state.position = pos;
        joinedRoom.state.updatedAt = now;
      } else if (msg.type === 'pause') {
        joinedRoom.state.playing = false;
        joinedRoom.state.position = pos;
        joinedRoom.state.updatedAt = now;
        store.clearAllBuffering(joinedRoom);
      } else if (msg.type === 'seek') {
        joinedRoom.state.position = pos;
        joinedRoom.state.updatedAt = now;
      }

      store.broadcastState(joinedRoom);
    });

    ws.on('close', () => {
      if (!joinedRoom) return;
      joinedRoom.clients.delete(ws);
      store.setClientBuffering(joinedRoom, clientId, false);
      console.log(`[ws] leave room=${joinedRoom.id} viewers=${joinedRoom.clients.size}`);
      store.broadcastState(joinedRoom);
    });
  });

  return {
    server,
    wss,
    store,
    setShareOrigin: (origin) => {
      shareOrigin = origin;
    },
  };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const port = Number(process.env.PORT || 3000);
  const { server, setShareOrigin } = createWatchPartyServer();
  let stopTunnel = null;

  server.listen(port, '0.0.0.0', () => {
    console.log(`Watch Party server listening on http://0.0.0.0:${port}`);
    if (process.env.ENABLE_TUNNEL !== '0') {
      stopTunnel = startQuickTunnel(port, (tunnelUrl) => {
        setShareOrigin(tunnelUrl);
        console.log(`Public share URL: ${tunnelUrl}`);
      });
    }
  });

  const shutdown = () => {
    stopTunnel?.();
    server.close(() => process.exit(0));
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
