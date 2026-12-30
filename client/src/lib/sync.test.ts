import test from 'node:test';
import assert from 'node:assert/strict';
import { computeDriftAction, expectedPosition, formatTime, parseRoomInput, pickBestClockSample } from './sync.ts';

test('pickBestClockSample selects lowest RTT sample', () => {
  const best = pickBestClockSample([
    { rtt: 80, offset: 10 },
    { rtt: 12, offset: 42 },
    { rtt: 45, offset: 20 },
  ]);
  assert.deepEqual(best, { rtt: 12, offset: 42 });
  assert.equal(pickBestClockSample([]), null);
});

test('computeDriftAction handles playing, nudging, hard seek, and paused', () => {
  assert.deepEqual(
    computeDriftAction({ videoTime: 10.02, expectedTime: 10, playing: true, held: false }),
    { action: 'rate', rate: 1 }
  );
  assert.deepEqual(
    computeDriftAction({ videoTime: 10.2, expectedTime: 10, playing: true, held: false }),
    { action: 'rate', rate: 0.95 }
  );
  assert.deepEqual(
    computeDriftAction({ videoTime: 9.8, expectedTime: 10, playing: true, held: false }),
    { action: 'rate', rate: 1.05 }
  );
  assert.deepEqual(
    computeDriftAction({ videoTime: 11, expectedTime: 10, playing: true, held: false }),
    { action: 'seek', target: 10, rate: 1 }
  );
  assert.deepEqual(
    computeDriftAction({ videoTime: 10.2, expectedTime: 10, playing: false, held: false }),
    { action: 'seek', target: 10, rate: 1 }
  );
  assert.deepEqual(
    computeDriftAction({ videoTime: 10.05, expectedTime: 10, playing: true, held: true }),
    { action: 'none', rate: 1 }
  );
});

test('expectedPosition, formatTime, and parseRoomInput', () => {
  assert.equal(
    expectedPosition({ playing: true, held: false, position: 5, updatedAt: 1000, status: 'ready' }, 2500),
    6.5
  );
  assert.equal(formatTime(65), '1:05');
  assert.equal(formatTime(3665), '1:01:05');
  assert.equal(parseRoomInput('abc123-xyz'), 'abc123-xyz');
  assert.equal(parseRoomInput('http://localhost:3000/?room=abc123-xyz'), 'abc123-xyz');
  assert.equal(parseRoomInput('not valid!'), null);
});
