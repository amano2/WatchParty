import fs from 'node:fs';
import path from 'node:path';
import { expectedPosition, generateHostKey, generateRoomId, hashHostKey, isValidRoomId } from './sync.js';

export function createRoomStore({ mediaDir, bufferingTimeoutMs = 20_000 } = {}) {
  const rooms = new Map();

  function makeRoom(id, hostKeyHash, status = 'empty') {
    return {
      id,
      hostKeyHash,
      clients: new Set(),
      buffering: new Map(), // clientId -> timeoutId
      state: {
        playing: false,
        position: 0,
        updatedAt: Date.now(),
        status,
        held: false,
        locked: false,
        holdCount: 0,
      },
    };
  }

  function createRoom() {
    let id = generateRoomId();
    while (rooms.has(id)) id = generateRoomId();
    const hostKey = generateHostKey();
    const room = makeRoom(id, hashHostKey(hostKey), 'empty');
    rooms.set(id, room);
    return { roomId: id, hostKey };
  }

  function getOrCreateRoom(id) {
    if (!isValidRoomId(id)) return null;
    let room = rooms.get(id);
    if (!room) {
      const playlistPath = path.join(mediaDir, id, 'index.m3u8');
      const status = fs.existsSync(playlistPath) ? 'ready' : 'empty';
      room = makeRoom(id, undefined, status);
      rooms.set(id, room);
    }
    return room;
  }

  function publicState(room) {
    return {
      ...room.state,
      viewerCount: room.clients.size,
    };
  }

  function broadcastState(room) {
    const payload = JSON.stringify({ type: 'state', state: publicState(room) });
    for (const ws of room.clients) {
      if (ws.readyState === 1) {
        ws.send(payload);
      }
    }
  }

  function clearAllBuffering(room) {
    for (const timer of room.buffering.values()) {
      clearTimeout(timer);
    }
    room.buffering.clear();
    room.state.held = false;
    room.state.holdCount = 0;
  }

  function setClientBuffering(room, clientId, isBuffering) {
    if (room.state.status !== 'ready') return false;
    const now = Date.now();

    if (isBuffering) {
      if (!room.state.playing) return false;
      const existing = room.buffering.get(clientId);
      if (existing) clearTimeout(existing);

      const timer = setTimeout(() => {
        // Safety valve: drop stalled/dead client after timeout so room cannot freeze.
        if (room.buffering.delete(clientId)) {
          recomputeHold(room, Date.now());
          broadcastState(room);
        }
      }, bufferingTimeoutMs);
      timer.unref?.();
      room.buffering.set(clientId, timer);

      return recomputeHold(room, now);
    }

    const timer = room.buffering.get(clientId);
    if (!timer) return false;
    clearTimeout(timer);
    room.buffering.delete(clientId);
    return recomputeHold(room, now);
  }

  function recomputeHold(room, now) {
    const count = room.buffering.size;
    if (count > 0 && room.state.playing) {
      if (!room.state.held) {
        room.state.position = expectedPosition(room.state, now);
        room.state.updatedAt = now;
        room.state.held = true;
      }
      const changed = room.state.holdCount !== count;
      room.state.holdCount = count;
      return changed || room.state.held;
    }

    if (room.state.held || room.state.holdCount !== 0) {
      room.state.held = false;
      room.state.holdCount = 0;
      room.state.updatedAt = now;
      return true;
    }
    return false;
  }

  return {
    rooms,
    createRoom,
    getOrCreateRoom,
    publicState,
    broadcastState,
    clearAllBuffering,
    setClientBuffering,
  };
}
