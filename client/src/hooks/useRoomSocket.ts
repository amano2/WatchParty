import { useCallback, useEffect, useRef, useState } from 'react';
import type { ConnectionStatus, RoomState } from '../types';

const BACKOFF_MS = [1000, 2000, 4000, 8000];

const INITIAL_STATE: RoomState = {
  playing: false,
  position: 0,
  updatedAt: 0,
  status: 'empty',
  held: false,
  locked: false,
  holdCount: 0,
  viewerCount: 0,
};

type MessageListener = (msg: Record<string, unknown>) => void;

export function useRoomSocket(roomId: string, hostKey: string | null) {
  const [roomState, setRoomState] = useState<RoomState>(INITIAL_STATE);
  const [connectionStatus, setConnectionStatus] = useState<ConnectionStatus>('connecting');
  const [lastError, setLastError] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const listenersRef = useRef<Set<MessageListener>>(new Set());
  const attemptRef = useRef(0);

  const addMessageListener = useCallback((fn: MessageListener) => {
    listenersRef.current.add(fn);
    return () => {
      listenersRef.current.delete(fn);
    };
  }, []);

  const send = useCallback((payload: Record<string, unknown>) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }, []);

  useEffect(() => {
    let disposed = false;
    let reconnectTimer: number | undefined;

    const connect = () => {
      if (disposed) return;
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${proto}//${window.location.host}/ws`);
      wsRef.current = ws;

      ws.onopen = () => {
        if (disposed) return;
        attemptRef.current = 0;
        setConnectionStatus('connected');
        setLastError(null);
        ws.send(JSON.stringify({ type: 'join', room: roomId, ...(hostKey ? { hostKey } : {}) }));
      };

      ws.onmessage = (event) => {
        let msg: Record<string, unknown>;
        try {
          msg = JSON.parse(event.data as string);
        } catch {
          return;
        }
        if (msg.type === 'state' && msg.state) {
          setRoomState(msg.state as RoomState);
        } else if (msg.type === 'error' && typeof msg.code === 'string') {
          setLastError(msg.code);
        }
        for (const fn of listenersRef.current) fn(msg);
      };

      ws.onclose = () => {
        if (disposed) return;
        setConnectionStatus('reconnecting');
        const delay = BACKOFF_MS[Math.min(attemptRef.current, BACKOFF_MS.length - 1)];
        attemptRef.current += 1;
        reconnectTimer = window.setTimeout(connect, delay);
      };
    };

    connect();
    return () => {
      disposed = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      wsRef.current?.close();
      wsRef.current = null;
    };
  }, [roomId, hostKey]);

  return { roomState, connectionStatus, lastError, send, addMessageListener };
}
