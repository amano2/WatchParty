import type { RefObject } from 'react';
import { AlertCircle, Loader2, Play } from 'lucide-react';
import type { RoomState } from '../types';
import { ProgressRing } from './ProgressRing';
import { UploadDropzone } from './UploadDropzone';

export function PlayerStage({
  videoRef,
  roomState,
  isHost,
  uploadPercent,
  uploadSpeedMbps,
  errorMessage,
  autoplayBlocked,
  onSelectFile,
  onRetry,
  onJoinPlayback,
}: {
  videoRef: RefObject<HTMLVideoElement>;
  roomState: RoomState;
  isHost: boolean;
  uploadPercent: number;
  uploadSpeedMbps: number;
  errorMessage: string | null;
  autoplayBlocked: boolean;
  onSelectFile: (file: File) => void;
  onRetry: () => void;
  onJoinPlayback: () => void;
}) {
  const { status, held, holdCount } = roomState;

  return (
    <div className="relative w-full aspect-video rounded-panel overflow-hidden bg-[#050408] border border-white/10 flex items-center justify-center">
      <video
        ref={videoRef}
        playsInline
        preload="auto"
        className={`w-full h-full object-contain transition-opacity duration-200 ${
          status === 'ready' ? 'opacity-100' : 'opacity-0 pointer-events-none absolute inset-0'
        }`}
      />

      {status === 'empty' && (
        <UploadDropzone isHost={isHost} onSelectFile={onSelectFile} />
      )}

      {status === 'uploading' && (
        isHost ? (
          <ProgressRing percent={uploadPercent} speedMbps={uploadSpeedMbps} />
        ) : (
          <div className="flex flex-col items-center gap-3 text-center p-6">
            <Loader2 className="h-8 w-8 text-accent animate-spin" />
            <p className="text-sm font-medium text-ink">Host is uploading…</p>
          </div>
        )
      )}

      {status === 'processing' && (
        <div className="flex flex-col items-center gap-4 text-center p-6 w-full max-w-sm">
          <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
            <div className="h-full w-1/2 rounded-full bg-accent animate-pulse" />
          </div>
          <p className="text-sm text-ink">
            Preparing the movie. This can take a few minutes.
          </p>
        </div>
      )}

      {status === 'error' && (
        <div className="flex flex-col items-center gap-4 text-center p-6">
          <div className="inline-flex items-center gap-2 rounded-full bg-err/15 border border-err/40 px-4 py-2 text-sm text-err">
            <AlertCircle className="h-4 w-4" />
            <span>{errorMessage || 'Something went wrong with the video.'}</span>
          </div>
          {isHost && (
            <button
              type="button"
              onClick={onRetry}
              className="min-h-[44px] px-5 rounded-btn bg-white/10 hover:bg-white/15 border border-white/15 text-sm font-medium text-ink transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              Try again
            </button>
          )}
        </div>
      )}

      {status === 'ready' && held && (
        <div className="absolute inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center pointer-events-none">
          <div className="glass-panel rounded-full px-5 py-2.5 flex items-center gap-2.5 text-sm font-medium text-ink">
            <Loader2 className="h-4 w-4 text-warn animate-spin" />
            <span>
              Waiting for {holdCount || 1} viewer{holdCount === 1 ? '' : 's'} to catch up
            </span>
          </div>
        </div>
      )}

      {status === 'ready' && autoplayBlocked && (
        <div className="absolute inset-0 bg-black/55 flex items-center justify-center">
          <button
            type="button"
            onClick={onJoinPlayback}
            className="min-h-[44px] px-6 py-3 rounded-btn bg-accent hover:bg-accent/90 text-sm font-semibold text-white shadow-[0_0_28px_rgba(139,124,255,0.45)] flex items-center gap-2 transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            <Play className="h-4 w-4" />
            <span>Tap to join playback</span>
          </button>
        </div>
      )}
    </div>
  );
}
