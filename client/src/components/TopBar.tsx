import { useState } from 'react';
import { Check, Copy, Lock, Unlock, Users, WifiOff } from 'lucide-react';
import type { ConnectionStatus } from '../types';

export function TopBar({
  roomId,
  viewerCount,
  connectionStatus,
  isHost,
  locked,
  shareOrigin,
  onToggleLock,
}: {
  roomId: string;
  viewerCount: number;
  connectionStatus: ConnectionStatus;
  isHost: boolean;
  locked: boolean;
  shareOrigin?: string | null;
  onToggleLock: () => void;
}) {
  const [copied, setCopied] = useState(false);

  const copyLink = async () => {
    const origin = shareOrigin || window.location.origin;
    const shareUrl = `${origin}/?room=${roomId}`;
    await navigator.clipboard.writeText(shareUrl).catch(() => {});
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  };

  return (
    <header className="glass-panel rounded-panel px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-3">
        <span className="text-sm font-semibold tracking-tight text-ink">
          Room <span className="font-mono text-ink-muted">{roomId}</span>
        </span>

        {connectionStatus === 'reconnecting' && (
          <span
            role="status"
            aria-live="polite"
            className="inline-flex items-center gap-1.5 rounded-full bg-warn/15 border border-warn/40 px-3 py-1 text-xs font-medium text-warn"
          >
            <WifiOff className="h-3.5 w-3.5" />
            Reconnecting…
          </span>
        )}
      </div>

      <div className="flex items-center gap-2">
        {isHost && (
          <button
            type="button"
            onClick={onToggleLock}
            aria-pressed={locked}
            title={locked ? 'Unlock controls for everyone' : 'Lock controls to host only'}
            className="min-h-[44px] px-3 rounded-btn bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-medium text-ink flex items-center gap-1.5 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
          >
            {locked ? <Lock className="h-4 w-4 text-accent" /> : <Unlock className="h-4 w-4 text-ink-muted" />}
            <span>{locked ? 'Host only' : 'Anyone controls'}</span>
          </button>
        )}

        <button
          type="button"
          onClick={copyLink}
          className="min-h-[44px] px-3.5 rounded-btn bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-medium text-ink flex items-center gap-1.5 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          {copied ? <Check className="h-4 w-4 text-ok" /> : <Copy className="h-4 w-4 text-ink-muted" />}
          <span>{copied ? 'Copied' : 'Copy link'}</span>
        </button>

        <div
          aria-label={`${viewerCount} viewers in room`}
          className="min-h-[44px] px-3.5 rounded-full bg-white/5 border border-white/10 text-xs font-medium text-ink flex items-center gap-2"
        >
          <span className="h-2 w-2 rounded-full bg-ok" aria-hidden="true" />
          <Users className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
          <span className="tabular-nums">{viewerCount} here</span>
        </div>
      </div>
    </header>
  );
}
