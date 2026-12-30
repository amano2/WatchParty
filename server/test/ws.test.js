import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { WebSocket } from 'ws';
import { createWatchPartyServer } from '../index.js';

function nextState(ws, predicate) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Timed out waiting for WS message')), 3000);
    const onMessage = (raw) => {
      const msg = JSON.parse(raw.toString());
      if (!predicate || predicate(msg)) {
        clearTimeout(timer);
        ws.off('message', onMessage);
        resolve(msg);
      }
    };
    ws.on('message', onMessage);
  });
}

function connectWs(url) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    ws.once('open', () => resolve(ws));
    ws.once('error', reject);
  });
}

test('HTTP + WebSocket sync, late join, buffer hold/release, and host lock', async () => {
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'watchparty-test-'));
  const { server, store } = createWatchPartyServer({
    mediaDir: tmpDir,
    bufferingTimeoutMs: 120,
    transcoder: (_src, outDir, onDone) => {
      fs.writeFile(path.join(outDir, 'index.m3u8'), '#EXTM3U\n').then(() => onDone(true));
    },
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}`;
  const wsUrl = `ws://127.0.0.1:${port}/ws`;

  try {
    // 0. Config endpoint returns shareOrigin
    const cfgRes = await fetch(`${baseUrl}/api/config`);
    assert.equal(cfgRes.status, 200);
    assert.deepEqual(await cfgRes.json(), { shareOrigin: null });

    // 1. Create room
    const createRes = await fetch(`${baseUrl}/api/rooms`, { method: 'POST' });
    assert.equal(createRes.status, 201);
    const { roomId, hostKey } = await createRes.json();
    assert.match(roomId, /^[a-z0-9-]{3,32}$/);
    assert.ok(hostKey.length >= 20);

    // 2. Upload requires valid host key and video/* content-type
    const badKeyRes = await fetch(`${baseUrl}/upload/${roomId}`, {
      method: 'POST',
      headers: { 'Content-Type': 'video/mp4', 'x-host-key': 'wrong' },
      body: 'abc',
    });
    assert.equal(badKeyRes.status, 403);

    const badTypeRes = await fetch(`${baseUrl}/upload/${roomId}`, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain', 'x-host-key': hostKey },
      body: 'abc',
    });
    assert.equal(badTypeRes.status, 400);

    const uploadRes = await fetch(`${baseUrl}/upload/${roomId}`, {
      method: 'POST',
      headers: { 'Content-Type': 'video/mp4', 'x-host-key': hostKey },
      body: Buffer.from('fake-video-bytes'),
    });
    assert.equal(uploadRes.status, 202);

    // Wait briefly for mock transcoder
    await new Promise((r) => setTimeout(r, 30));
    assert.equal(store.getOrCreateRoom(roomId).state.status, 'ready');

    // 3. Connect two clients
    const c1 = await connectWs(wsUrl);
    const c1Join = nextState(c1, (m) => m.type === 'state');
    c1.send(JSON.stringify({ type: 'join', room: roomId, hostKey }));
    const s1 = await c1Join;
    assert.equal(s1.state.status, 'ready');
    assert.equal(s1.state.viewerCount, 1);

    const c2 = await connectWs(wsUrl);
    const c2Join = nextState(c2, (m) => m.type === 'state');
    c2.send(JSON.stringify({ type: 'join', room: roomId }));
    const s2 = await c2Join;
    assert.equal(s2.state.viewerCount, 2);

    // 4. Play fan-out
    const c2Play = nextState(c2, (m) => m.type === 'state' && m.state.playing === true);
    c1.send(JSON.stringify({ type: 'play', position: 15 }));
    const playMsg = await c2Play;
    assert.equal(playMsg.state.position, 15);

    // 5. Buffer hold + release
    const c1Hold = nextState(c1, (m) => m.type === 'state' && m.state.held === true);
    c2.send(JSON.stringify({ type: 'buffering', value: true }));
    const holdMsg = await c1Hold;
    assert.equal(holdMsg.state.holdCount, 1);

    const c1Release = nextState(c1, (m) => m.type === 'state' && m.state.held === false);
    c2.send(JSON.stringify({ type: 'buffering', value: false }));
    await c1Release;

    // 6. Safety valve drops stalled client after bufferingTimeoutMs (120ms)
    const c1SafetyRelease = nextState(c1, (m) => m.type === 'state' && m.state.held === false);
    c2.send(JSON.stringify({ type: 'buffering', value: true }));
    await c1SafetyRelease;

    // 7. Host lock blocks viewer play/pause/seek
    const c2Lock = nextState(c2, (m) => m.type === 'state' && m.state.locked === true);
    c1.send(JSON.stringify({ type: 'lock', value: true }));
    await c2Lock;

    const c2Err = nextState(c2, (m) => m.type === 'error' && m.code === 'forbidden');
    c2.send(JSON.stringify({ type: 'pause', position: 20 }));
    await c2Err;

    c1.close();
    c2.close();
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await fs.rm(tmpDir, { recursive: true, force: true });
  }
});
