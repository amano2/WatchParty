import { useCallback, useEffect, useRef } from 'react';
import { pickBestClockSample, type ClockSample } from '../lib/sync';
import type { ConnectionStatus } from '../types';

export function useClockOffset(
  connectionStatus: ConnectionStatus,
  send: (payload: Record<string, unknown>) => void,
  addMessageListener: (fn: (msg: Record<string, unknown>) => void) => () => void
) {
  const offsetRef = useRef(0);
  const samplesRef = useRef<ClockSample[]>([]);

  useEffect(() => {
    return addMessageListener((msg) => {
      if (msg.type !== 'pong' || typeof msg.t !== 'number' || typeof msg.server !== 'number') {
        return;
      }
      const now = Date.now();
      const rtt = Math.max(0, now - msg.t);
      const offset = msg.server + rtt / 2 - now;
      samplesRef.current = [...samplesRef.current.slice(-9), { rtt, offset }];
      const best = pickBestClockSample(samplesRef.current);
      if (best) offsetRef.current = best.offset;
    });
  }, [addMessageListener]);

  useEffect(() => {
    if (connectionStatus !== 'connected') return;
    samplesRef.current = [];

    const timers: number[] = [];
    for (let i = 0; i < 5; i++) {
      timers.push(
        window.setTimeout(() => send({ type: 'ping', t: Date.now() }), i * 300)
      );
    }
    const interval = window.setInterval(() => {
      send({ type: 'ping', t: Date.now() });
    }, 30_000);

    return () => {
      timers.forEach((t) => window.clearTimeout(t));
      window.clearInterval(interval);
    };
  }, [connectionStatus, send]);

  return useCallback(() => Date.now() + offsetRef.current, []);
}
