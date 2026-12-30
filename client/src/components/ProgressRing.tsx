export function ProgressRing({
  percent,
  speedMbps,
}: {
  percent: number;
  speedMbps: number;
}) {
  const radius = 34;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, percent));
  const offset = circumference - (clamped / 100) * circumference;

  return (
    <div className="flex flex-col items-center gap-3">
      <div className="relative h-24 w-24 flex items-center justify-center">
        <svg className="h-24 w-24 -rotate-90" viewBox="0 0 80 80" aria-hidden="true">
          <circle
            cx="40"
            cy="40"
            r={radius}
            fill="none"
            stroke="rgba(255,255,255,0.12)"
            strokeWidth="6"
          />
          <circle
            cx="40"
            cy="40"
            r={radius}
            fill="none"
            stroke="#8b7cff"
            strokeWidth="6"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            className="transition-all duration-150 ease-out"
          />
        </svg>
        <span className="absolute text-base font-semibold tabular-nums text-ink">
          {Math.round(clamped)}%
        </span>
      </div>
      <p className="text-sm text-ink-muted tabular-nums">
        Uploading… {speedMbps.toFixed(1)} MB/s
      </p>
    </div>
  );
}
