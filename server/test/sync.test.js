import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampPosition,
  expectedPosition,
  generateHostKey,
  generateRoomId,
  hashHostKey,
  isValidRoomId,
  verifyHostKey,
} from '../lib/sync.js';

test('isValidRoomId accepts valid slugs and rejects invalid ones', () => {
  assert.equal(isValidRoomId('abc'), true);
  assert.equal(isValidRoomId('abc123-xyz'), true);
  assert.equal(isValidRoomId('ab'), false);
  assert.equal(isValidRoomId('../etc'), false);
  assert.equal(isValidRoomId('ABC'), false);
  assert.equal(isValidRoomId('a'.repeat(33)), false);
  assert.equal(isValidRoomId(null), false);
});

test('expectedPosition advances only when playing and not held', () => {
  const base = { playing: true, held: false, position: 10, updatedAt: 1000 };
  assert.equal(expectedPosition(base, 3500), 12.5);
  assert.equal(expectedPosition({ ...base, playing: false }, 3500), 10);
  assert.equal(expectedPosition({ ...base, held: true }, 3500), 10);
  assert.equal(expectedPosition(base, 500), 10); // clock skew guard
});

test('clampPosition handles missing, negative, and NaN', () => {
  assert.equal(clampPosition(-5, 12), 0);
  assert.equal(clampPosition(42.5, 12), 42.5);
  assert.equal(clampPosition(undefined, 12), 12);
  assert.equal(clampPosition(Number.NaN, 7), 7);
  assert.equal(clampPosition(Infinity, -3), 0);
});

test('roomId and hostKey generation/verification', () => {
  const id = generateRoomId();
  assert.equal(isValidRoomId(id), true);

  const key = generateHostKey();
  const hash = hashHostKey(key);
  assert.equal(verifyHostKey(key, hash), true);
  assert.equal(verifyHostKey('wrong-key', hash), false);
  assert.equal(verifyHostKey('', hash), false);
});
