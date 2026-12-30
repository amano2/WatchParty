import type { RoomState } from '../types.ts';

export interface ClockSample {
  rtt: number;
  offset: number;
}

export function expectedPosition(state: RoomState, serverNowMs: number): number {
  if (state.playing && !state.held) {
    const elapsed = Math.max(0, serverNowMs - state.updatedAt) / 1000;
    return Math.max(0, state.position + elapsed);
  }
  return Math.max(0, state.position || 0);
}

export function pickBestClockSample(samples: ClockSample[]): ClockSample | null {
  if (samples.length === 0) return null;
  let best = samples[0];
  for (let i = 1; i < samples.length; i++) {
    if (samples[i].rtt < best.rtt) best = samples[i];
  }
  return best;
}

export interface DriftDecision {
  action: 'none' | 'seek' | 'rate';
  target?: number;
  rate: number;
}

export function computeDriftAction({
  videoTime,
  expectedTime,
  playing,
  held,
}: {
  videoTime: number;
  expectedTime: number;
  playing: boolean;
  held: boolean;
}): DriftDecision {
  const drift = videoTime - expectedTime;
  const absDrift = Math.abs(drift);

  if (!playing || held) {
    if (absDrift > 0.1) {
      return { action: 'seek', target: expectedTime, rate: 1 };
    }
    return { action: 'none', rate: 1 };
  }

  if (absDrift > 0.5) {
    return { action: 'seek', target: expectedTime, rate: 1 };
  }
  if (absDrift >= 0.05) {
    return { action: 'rate', rate: drift > 0 ? 0.95 : 1.05 };
  }
  return { action: 'rate', rate: 1 };
}

export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const mm = h > 0 ? String(m).padStart(2, '0') : String(m);
  const ss = String(s).padStart(2, '0');
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

export function parseRoomInput(input: string): string | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  if (/^[a-z0-9-]{3,32}$/.test(trimmed)) return trimmed;
  try {
    const url = new URL(trimmed);
    const room = url.searchParams.get('room');
    if (room && /^[a-z0-9-]{3,32}$/.test(room)) return room;
  } catch {
    return null;
  }
  return null;
}
