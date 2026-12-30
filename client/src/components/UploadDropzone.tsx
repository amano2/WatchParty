import { useRef, useState, type DragEvent } from 'react';
import { Film, Upload } from 'lucide-react';

export function UploadDropzone({
  isHost,
  onSelectFile,
}: {
  isHost: boolean;
  onSelectFile: (file: File) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  if (!isHost) {
    return (
      <div className="flex flex-col items-center justify-center text-center p-8 gap-3">
        <div className="h-14 w-14 rounded-full bg-white/5 border border-white/10 flex items-center justify-center">
          <Film className="h-6 w-6 text-ink-muted" />
        </div>
        <h2 className="text-lg font-semibold tracking-tight text-ink">
          Waiting for the host to upload a movie
        </h2>
        <p className="text-sm text-ink-muted max-w-sm">
          Playback starts automatically once the host’s video is ready.
        </p>
      </div>
    );
  }

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) onSelectFile(file);
  };

  const onTunnel = typeof window !== 'undefined' && window.location.hostname.endsWith('.trycloudflare.com');

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={handleDrop}
      className={`w-full h-full flex flex-col items-center justify-center text-center p-8 gap-4 border-2 border-dashed rounded-panel transition-colors duration-150 ${
        dragging ? 'border-accent bg-accent/10' : 'border-white/15 bg-black/30'
      }`}
    >
      <div className="h-14 w-14 rounded-full bg-accent/15 border border-accent/40 flex items-center justify-center">
        <Upload className="h-6 w-6 text-accent" />
      </div>
      <div>
        <h2 className="text-lg font-semibold tracking-tight text-ink">
          Drop a video or browse
        </h2>
        <p className="text-sm text-ink-muted mt-1">
          Transcoded to 720p HLS on your PC for smooth synced playback.
        </p>
        {onTunnel && (
          <p className="text-xs text-warn mt-1.5">
            Upload from http://localhost:3000 to avoid Cloudflare tunnel size limits.
          </p>
        )}
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="video/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onSelectFile(file);
          e.target.value = '';
        }}
      />
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        className="min-h-[44px] px-5 rounded-btn bg-accent hover:bg-accent/90 text-sm font-medium text-white shadow-[0_0_24px_rgba(139,124,255,0.35)] transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      >
        Choose video file
      </button>
    </div>
  );
}
