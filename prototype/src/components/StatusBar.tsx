import { IconPlugConnected } from "@tabler/icons-react";

interface Props {
  contextUsed: number;
}

/**
 * Bottom status bar — hermes StatusbarControls pattern: slim 20px bar,
 * left cluster + right cluster, 11px muted text. Model selection now lives
 * in the composer's bottom toolbar (t3code), not here.
 */
export function StatusBar({ contextUsed }: Props): React.JSX.Element {
  const over90 = contextUsed > 90;

  return (
    <footer className="flex h-5 shrink-0 items-stretch justify-between gap-2 border-t border-ink-700 bg-ink-900 px-1.5 text-[11px] text-ink-500 select-none">
      {/* Left cluster */}
      <div className="flex min-w-0 items-stretch gap-0.5">
        <div className="flex items-center gap-1 px-1.5 text-ink-500">
          <IconPlugConnected size={11} className="text-accent-400" />
          <span className="hidden sm:inline">engine</span>
          <span className="text-accent-400">✓</span>
        </div>
        <div className="flex items-center gap-1.5 px-1.5">
          <span className="hidden text-ink-600 md:inline">context</span>
          <div className="h-[3px] w-16 overflow-hidden rounded-full bg-ink-700">
            <div
              className={`h-full rounded-full transition-all ${over90 ? "bg-red-500/80" : "bg-accent-500/80"}`}
              style={{ width: `${contextUsed}%` }}
            />
          </div>
          <span className={`font-mono ${over90 ? "text-red-400" : "text-ink-500"}`}>
            {Math.round(contextUsed)}%
          </span>
        </div>
      </div>

      {/* Right cluster (reserved for future status items) */}
      <div className="flex min-w-0 items-stretch gap-0.5" />
    </footer>
  );
}