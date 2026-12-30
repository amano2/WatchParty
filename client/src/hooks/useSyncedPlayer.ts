import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import Hls from 'hls.js';
import { computeDriftAction, expectedPosition } from '../lib/sync';
import type { RoomState } from '../types';

export function useSyncedPlayer({
  videoRef,
  roomId,
  roomState,
  serverNow,
  send,
}: {
  videoRef: RefObject<HTMLVideoElement>;
  roomId: string;
  roomState: RoomState;
  serverNow: () => number;
  send: (payload: Record<string, unknown>) => void;
}) {
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);

  const ignoreUntilRef = useRef(0);
  const stateRef = useRef(roomState);
  stateRef.current = roomState;

  const suppressEcho = () => {
    ignoreUntilRef.current = Date.now() + 500;
  };

  const tryPlay = useCallback(async () => {
    const video = videoRef.current;
    if (!video) return;
    try {
      await video.play();
      setAutoplayBlocked(false);
    } catch {
      setAutoplayBlocked(true);
    }
  }, [videoRef]);

  // Attach HLS stream whenever room becomes ready
  useEffect(() => {
    const video = videoRef.current;
    if (!video || roomState.status !== 'ready') return;

    const src = `/media/${roomId}/index.m3u8?v=${roomState.updatedAt}`;
    let hls: Hls | null = null;

    if (Hls.isSupported()) {
      hls = new Hls({ startPosition: -1 });
      hls.loadSource(src);
      hls.attachMedia(video);
    } else if (video.canPlayType('application/vnd.apple.mpegurl')) {
      video.src = src;
    }

    return () => {
      if (hls) {
        hls.destroy();
      } else {
        video.removeAttribute('src');
        video.load();
      }
    };
  }, [roomId, roomState.status, videoRef]);

  // Apply remote state changes
  useEffect(() => {
    const video = videoRef.current;
    if (!video || roomState.status !== 'ready') return;

    const target = expectedPosition(roomState, serverNow());
    suppressEcho();

    if (Math.abs(video.currentTime - target) > 0.5) {
      video.currentTime = target;
    }

    if (roomState.playing && !roomState.held) {
      void tryPlay();
    } else {
      video.pause();
      video.playbackRate = 1;
      setAutoplayBlocked(false);
    }
  }, [
    roomState.status,
    roomState.playing,
    roomState.held,
    roomState.position,
    roomState.updatedAt,
    serverNow,
    tryPlay,
    videoRef,
  ]);

  // 1s drift correction loop
  useEffect(() => {
    if (roomState.status !== 'ready') return;
    const interval = window.setInterval(() => {
      const video = videoRef.current;
      const st = stateRef.current;
      if (!video || st.status !== 'ready' || video.readyState < 1) return;

      const decision = computeDriftAction({
        videoTime: video.currentTime,
        expectedTime: expectedPosition(st, serverNow()),
        playing: st.playing,
        held: Boolean(st.held),
      });

      if (decision.action === 'seek' && decision.target !== undefined) {
        suppressEcho();
        video.currentTime = decision.target;
        video.playbackRate = 1;
      } else if (decision.action === 'rate') {
        video.playbackRate = decision.rate;
      }
    }, 1000);

    return () => window.clearInterval(interval);
  }, [roomState.status, serverNow, videoRef]);

  // Video element events: timeupdate, durationchange, buffering
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    const onTimeUpdate = () => setCurrentTime(video.currentTime || 0);
    const onDuration = () => setDuration(Number.isFinite(video.duration) ? video.duration : 0);
    const onWaiting = () => {
      if (stateRef.current.playing && stateRef.current.status === 'ready') {
        send({ type: 'buffering', value: true });
      }
    };
    const onPlaying = () => {
      setAutoplayBlocked(false);
      if (stateRef.current.status === 'ready') {
        send({ type: 'buffering', value: false });
      }
    };

    video.addEventListener('timeupdate', onTimeUpdate);
    video.addEventListener('durationchange', onDuration);
    video.addEventListener('waiting', onWaiting);
    video.addEventListener('stalled', onWaiting);
    video.addEventListener('playing', onPlaying);

    return () => {
      video.removeEventListener('timeupdate', onTimeUpdate);
      video.removeEventListener('durationchange', onDuration);
      video.removeEventListener('waiting', onWaiting);
      video.removeEventListener('stalled', onWaiting);
      video.removeEventListener('playing', onPlaying);
    };
  }, [send, videoRef]);

  return { autoplayBlocked, duration, currentTime, tryPlay, ignoreUntilRef };
}
