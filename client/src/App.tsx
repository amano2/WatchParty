import { useCallback, useEffect, useRef, useState } from 'react';
import { Film } from 'lucide-react';
import { ControlBar } from './components/ControlBar';
import { PlayerStage } from './components/PlayerStage';
import { TopBar } from './components/TopBar';
import { useClockOffset } from './hooks/useClockOffset';
import { useRoomSocket } from './hooks/useRoomSocket';
import { useSyncedPlayer } from './hooks/useSyncedPlayer';
import { expectedPosition, parseRoomInput } from './lib/sync';

function getRoomFromUrl(): string | null {
  const params = new URLSearchParams(window.location.search);
  const room = params.get('room');
  return room && /^[a-z0-9-]{3,32}$/.test(room) ? room : null;
}

function getStoredHostKey(roomId: string): string | null {
  return sessionStorage.getItem(`watchparty_host_${roomId}`);
}

function HomeScreen({ onEnterRoom }: { onEnterRoom: (roomId: string) => void }) {
  const [linkInput, setLinkInput] = useState('');
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleCreate = async () => {
    setCreating(true);
    setError(null);
    try {
      const res = await fetch('/api/rooms', { method: 'POST' });
      if (!res.ok) throw new Error('Could not create room.');
      const { roomId, hostKey } = await res.json();
      sessionStorage.setItem(`watchparty_host_${roomId}`, hostKey);
      onEnterRoom(roomId);
    } catch {
      setError('Could not reach the server. Please try again.');
    } finally {
      setCreating(false);
    }
  };

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseRoomInput(linkInput);
    if (!parsed) {
      setError('Enter a valid room link or room ID.');
      return;
    }
    onEnterRoom(parsed);
  };

  return (
    <main className="min-h-screen flex items-center justify-center p-4">
      <section className="glass-panel rounded-panel p-8 w-full max-w-md flex flex-col gap-6 text-center">
        <div className="mx-auto h-12 w-12 rounded-full bg-accent/15 border border-accent/40 flex items-center justify-center">
          <Film className="h-6 w-6 text-accent" />
        </div>
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink">Watch Party</h1>
          <p className="text-sm text-ink-muted mt-1.5">
            Upload a movie from your PC and watch it in sync with friends.
          </p>
        </div>

        <button
          type="button"
          onClick={handleCreate}
          disabled={creating}
          className="min-h-[44px] w-full rounded-btn bg-accent hover:bg-accent/90 disabled:opacity-60 text-sm font-semibold text-white shadow-[0_0_24px_rgba(139,124,255,0.35)] transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          {creating ? 'Creating room…' : 'Create room'}
        </button>

        <form onSubmit={handleJoinSubmit} className="flex flex-col gap-2 pt-2 border-t border-white/10">
          <label htmlFor="join-link" className="text-xs text-ink-muted text-left">
            Have a link? Paste it
          </label>
          <div className="flex gap-2">
            <input
              id="join-link"
              type="text"
              value={linkInput}
              onChange={(e) => setLinkInput(e.target.value)}
              placeholder="http://…/?room=abc123"
              className="flex-1 min-h-[44px] rounded-btn bg-black/30 border border-white/10 px-3 text-sm text-ink placeholder:text-ink-muted/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            />
            <button
              type="submit"
              className="min-h-[44px] px-4 rounded-btn bg-white/10 hover:bg-white/15 border border-white/10 text-sm font-medium text-ink transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              Join
            </button>
          </div>
        </form>

        {error && (
          <p role="alert" className="text-xs text-err">
            {error}
          </p>
        )}
      </section>
    </main>
  );
}

function RoomScreen({ roomId }: { roomId: string }) {
  const hostKey = getStoredHostKey(roomId);
  const isHost = Boolean(hostKey);

  const stageRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { roomState, connectionStatus, lastError, send, addMessageListener } = useRoomSocket(roomId, hostKey);
  const serverNow = useClockOffset(connectionStatus, send, addMessageListener);
  const { autoplayBlocked, duration, currentTime, tryPlay } = useSyncedPlayer({
    videoRef,
    roomId,
    roomState,
    serverNow,
    send,
  });

  const [uploadPercent, setUploadPercent] = useState(0);
  const [uploadSpeedMbps, setUploadSpeedMbps] = useState(0);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(1);
  const [fullscreen, setFullscreen] = useState(false);
  const [barsVisible, setBarsVisible] = useState(true);
  const [shareOrigin, setShareOrigin] = useState<string | null>(null);
  const hideTimerRef = useRef<number>();

  useEffect(() => {
    fetch('/api/config')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data && typeof data.shareOrigin === 'string') {
          setShareOrigin(data.shareOrigin);
        }
      })
      .catch(() => {});
  }, []);

  const uploadFile = useCallback((file: File) => {
    if (!hostKey) return;
    if (!file.type.startsWith('video/')) {
      setUploadError('Please select a video file.');
      return;
    }

    setUploadError(null);
    setUploadPercent(0);
    setUploadSpeedMbps(0);

    const xhr = new XMLHttpRequest();
    const startTime = Date.now();
    xhr.open('POST', `/upload/${roomId}`);
    xhr.setRequestHeader('x-host-key', hostKey);
    xhr.setRequestHeader('Content-Type', file.type || 'video/mp4');

    xhr.upload.onprogress = (e) => {
      if (!e.lengthComputable) return;
      setUploadPercent((e.loaded / e.total) * 100);
      const elapsedSec = Math.max(0.1, (Date.now() - startTime) / 1000);
      setUploadSpeedMbps(e.loaded / (1024 * 1024) / elapsedSec);
    };

    xhr.onerror = () => setUploadError('Upload failed. Check your connection.');
    xhr.onload = () => {
      if (xhr.status >= 400) {
        setUploadError('Upload rejected by server.');
      }
    };

    xhr.send(file);
  }, [hostKey, roomId]);

  const handlePlayPause = useCallback(() => {
    if (roomState.status !== 'ready') return;
    if (roomState.locked && !isHost) return;
    const pos = videoRef.current?.currentTime ?? expectedPosition(roomState, serverNow());
    send({ type: roomState.playing ? 'pause' : 'play', position: pos });
  }, [roomState, isHost, serverNow, send]);

  const handleSeek = useCallback((pos: number) => {
    if (roomState.status !== 'ready') return;
    if (roomState.locked && !isHost) return;
    send({ type: 'seek', position: pos });
  }, [roomState.status, roomState.locked, isHost, send]);

  const toggleMute = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    const next = !muted;
    video.muted = next;
    setMuted(next);
  }, [muted]);

  const handleVolumeChange = useCallback((vol: number) => {
    const video = videoRef.current;
    if (!video) return;
    video.volume = vol;
    video.muted = vol === 0;
    setVolume(vol);
    setMuted(vol === 0);
  }, []);

  const toggleFullscreen = useCallback(() => {
    if (!document.fullscreenElement) {
      void stageRef.current?.requestFullscreen().catch(() => {});
    } else {
      void document.exitFullscreen().catch(() => {});
    }
  }, []);

  useEffect(() => {
    const onFsChange = () => {
      const isFs = Boolean(document.fullscreenElement);
      setFullscreen(isFs);
      setBarsVisible(true);
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Auto-hide bars in fullscreen, reveal for 3s on pointer move
  const handlePointerMove = () => {
    if (!fullscreen) return;
    setBarsVisible(true);
    if (hideTimerRef.current) window.clearTimeout(hideTimerRef.current);
    hideTimerRef.current = window.setTimeout(() => setBarsVisible(false), 3000);
  };

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.code === 'Space') {
        e.preventDefault();
        handlePlayPause();
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        handleSeek(Math.max(0, (videoRef.current?.currentTime ?? 0) - 5));
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        handleSeek((videoRef.current?.currentTime ?? 0) + 5);
      } else if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        toggleFullscreen();
      } else if (e.key === 'm' || e.key === 'M') {
        e.preventDefault();
        toggleMute();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handlePlayPause, handleSeek, toggleFullscreen, toggleMute]);

  return (
    <main
      ref={stageRef}
      onPointerMove={handlePointerMove}
      className="min-h-screen flex flex-col justify-between gap-3 p-3 sm:p-5 max-w-6xl mx-auto"
    >
      <div className={`transition-opacity duration-200 ${fullscreen && !barsVisible ? 'opacity-0 pointer-events-none' : 'opacity-100'}`}>
        <TopBar
          roomId={roomId}
          viewerCount={roomState.viewerCount ?? 0}
          connectionStatus={connectionStatus}
          isHost={isHost}
          locked={Boolean(roomState.locked)}
          shareOrigin={shareOrigin}
          onToggleLock={() => send({ type: 'lock', value: !roomState.locked })}
        />
      </div>

      <div className="flex-1 flex items-center justify-center">
        <PlayerStage
          videoRef={videoRef}
          roomState={roomState}
          isHost={isHost}
          uploadPercent={uploadPercent}
          uploadSpeedMbps={uploadSpeedMbps}
          errorMessage={uploadError || (lastError === 'forbidden' ? 'Controls are locked by the host.' : null)}
          autoplayBlocked={autoplayBlocked}
          onSelectFile={uploadFile}
          onRetry={() => fileInputRef.current?.click()}
          onJoinPlayback={tryPlay}
        />
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="video/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) uploadFile(file);
          e.target.value = '';
        }}
      />

      <div className={`transition-opacity duration-200 ${fullscreen && !barsVisible ? 'opacity-0 pointer-events-none' : 'opacity-100'}`}>
        <ControlBar
          status={roomState.status}
          playing={roomState.playing}
          held={Boolean(roomState.held)}
          holdCount={roomState.holdCount ?? 0}
          locked={Boolean(roomState.locked)}
          isHost={isHost}
          currentTime={currentTime}
          duration={duration}
          muted={muted}
          volume={volume}
          fullscreen={fullscreen}
          onPlayPause={handlePlayPause}
          onSeek={handleSeek}
          onToggleMute={toggleMute}
          onVolumeChange={handleVolumeChange}
          onToggleFullscreen={toggleFullscreen}
          onUploadClick={() => fileInputRef.current?.click()}
        />
      </div>
    </main>
  );
}

export function App() {
  const [roomId, setRoomId] = useState<string | null>(() => getRoomFromUrl());

  useEffect(() => {
    const onPopState = () => setRoomId(getRoomFromUrl());
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const enterRoom = (id: string) => {
    window.history.pushState({}, '', `/?room=${id}`);
    setRoomId(id);
  };

  return roomId ? <RoomScreen roomId={roomId} /> : <HomeScreen onEnterRoom={enterRoom} />;
}
