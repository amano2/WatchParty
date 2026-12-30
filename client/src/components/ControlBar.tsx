import { useState } from 'react';
import { Maximize, Minimize, Pause, Play, Upload, Volume2, VolumeX } from 'lucide-react';
import { formatTime } from '../lib/sync';
import type { RoomStatus } from '../types';

export function ControlBar({
  status,
  playing,
  held,
  holdCount,
  locked,
  isHost,
  currentTime,
  duration,
  muted,
  volume,
  fullscreen,
  onPlayPause,
  onSeek,
  onToggleMute,
  onVolumeChange,
  onToggleFullscreen,
  onUploadClick,
}: {
  status: RoomStatus;
  playing: boolean;
  held: boolean;
  holdCount: number;
  locked: boolean;
  isHost: boolean;
  currentTime: number;
  duration: number;
  muted: boolean;
  volume: number;
  fullscreen: boolean;
  onPlayPause: () => void;
  onSeek: (time: number) => void;
  onToggleMute: () => void;
  onVolumeChange: (vol: number) => void;
  onToggleFullscreen: () => void;
  onUploadClick: () => void;
}) {
  const [scrubValue, setScrubValue] = useState<number | null>(null);
  const canControl = status === 'ready' && (!locked || isHost);
  const displayTime = scrubValue ?? currentTime;

  const statusText = (() => {
    if (status === 'empty') return 'Waiting for movie';
    if (status === 'uploading') return 'Uploading';
    if (status === 'processing') return 'Preparing movie';
    if (status === 'error') return 'Error';
    if (held) return `Waiting for ${holdCount || 1} viewer${holdCount === 1 ? '' : 's'}`;
    return playing ? 'Playing in sync' : 'Paused';
  })();

  const statusTone =
    status === 'error'
      ? 'bg-err/15 text-err border-err/40'
      : held || status === 'uploading' || status === 'processing'
        ? 'bg-warn/15 text-warn border-warn/40'
        : status === 'ready' && playing
          ? 'bg-ok/15 text-ok border-ok/40'
          : 'bg-white/5 text-ink-muted border-white/10';

  return (
    <div className="glass-panel rounded-panel px-4 py-3 flex flex-col gap-2.5">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onPlayPause}
          disabled={!canControl}
          aria-label={playing ? 'Pause' : 'Play'}
          className="min-h-[44px] min-w-[44px] rounded-btn bg-accent hover:bg-accent/90 disabled:opacity-40 disabled:pointer-events-none text-white flex items-center justify-center transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          {playing ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5" />}
        </button>

        <input
          type="range"
          aria-label="Seek timeline"
          min={0}
          max={duration > 0 ? duration : 0}
          step={0.1}
          value={displayTime}
          disabled={!canControl || duration <= 0}
          onChange={(e) => setScrubValue(Number(e.target.value))}
          onMouseUp={() => {
            if (scrubValue !== null) {
              onSeek(scrubValue);
              setScrubValue(null);
            }
          }}
          onTouchEnd={() => {
            if (scrubValue !== null) {
              onSeek(scrubValue);
              setScrubValue(null);
            }
          }}
          onKeyUp={() => {
            if (scrubValue !== null) {
              onSeek(scrubValue);
              setScrubValue(null);
            }
          }}
          className="flex-1 accent-[#8b7cff] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
        />

        <div className="text-xs text-ink-muted tabular-nums whitespace-nowrap">
          <time>{formatTime(displayTime)}</time>
          <span className="mx-1">/</span>
          <time>{formatTime(duration)}</time>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span
            role="status"
            aria-live="polite"
            className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-medium ${statusTone}`}
          >
            {statusText}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'Unmute' : 'Mute'}
            className="min-h-[44px] min-w-[44px] rounded-btn bg-white/5 hover:bg-white/10 border border-white/10 text-ink flex items-center justify-center transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            {muted || volume === 0 ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>

          <input
            type="range"
            aria-label="Volume"
            min={0}
            max={1}
            step={0.05}
            value={muted ? 0 : volume}
            onChange={(e) => onVolumeChange(Number(e.target.value))}
            className="w-20 accent-[#8b7cff] cursor-pointer hidden sm:block"
          />

          {isHost && (
            <button
              type="button"
              onClick={onUploadClick}
              className="min-h-[44px] px-3.5 rounded-btn bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-medium text-ink flex items-center gap-1.5 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              <Upload className="h-4 w-4 text-accent" />
              <span>Upload movie</span>
            </button>
          )}

          <button
            type="button"
            onClick={onToggleFullscreen}
            aria-label={fullscreen ? 'Exit fullscreen' : 'Fullscreen'}
            className="min-h-[44px] min-w-[44px] rounded-btn bg-white/5 hover:bg-white/10 border border-white/10 text-ink flex items-center justify-center transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            {fullscreen ? <Minimize className="h-4 w-4" /> : <Maximize className="h-4 w-4" />}
          </button>
        </div>
      </div>
    </div>
  );
}
