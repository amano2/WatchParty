import crypto from 'node:crypto';

export const ROOM_ID_RE = /^[a-z0-9-]{3,32}$/;

export function isValidRoomId(id) {
  return typeof id === 'string' && ROOM_ID_RE.test(id);
}

/**
 * Expected playback position in seconds at `nowMs`.
 */
export function expectedPosition(state, nowMs = Date.now()) {
  if (!state) return 0;
  if (state.playing && !state.held) {
    const elapsed = Math.max(0, nowMs - state.updatedAt) / 1000;
    return Math.max(0, state.position + elapsed);
  }
  return Math.max(0, state.position || 0);
}

/**
 * Clamp a client-supplied position to >= 0, falling back when missing or non-finite.
 */
export function clampPosition(pos, fallback = 0) {
  if (typeof pos !== 'number' || !Number.isFinite(pos)) {
    return Math.max(0, fallback);
  }
  return Math.max(0, pos);
}

export function generateRoomId() {
  const alphabet = 'abcdefghijklmnopqrstuvwxyz0123456789';
  const bytes = crypto.randomBytes(10);
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    out += alphabet[bytes[i] % alphabet.length];
  }
  return out;
}

export function generateHostKey() {
  return crypto.randomBytes(24).toString('base64url');
}

export function hashHostKey(key) {
  return crypto.createHash('sha256').update(String(key)).digest();
}

export function verifyHostKey(key, expectedHash) {
  if (typeof key !== 'string' || !key || !Buffer.isBuffer(expectedHash)) {
    return false;
  }
  const actual = hashHostKey(key);
  return actual.length === expectedHash.length && crypto.timingSafeEqual(actual, expectedHash);
}
