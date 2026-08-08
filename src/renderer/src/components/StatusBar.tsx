import { IconPlugConnected, IconLoader2, IconAlertTriangle, IconCheck } from "@tabler/icons-react";

export type EngineStatus = "idle" | "connecting" | "connected" | "error";

interface Props {
  engineStatus: EngineStatus;
  /** Context usage percent from getSessionStats(), or null when unavailable. */
  contextUsage: number | null;
  onRetry: () => void;
}

/**
 * Bottom status bar — hermes StatusbarControls pattern: slim 20px bar,
 * left cluster + right cluster, 11px muted text. Engine state + context bar.
 */
export function StatusBar({ engineStatus, contextUsage, onRetry }: Props): React.JSX.Element {
  const over90 = contextUsage !== null && contextUsage > 90;

  return (
    <footer className="flex h-5 shrink-0 items-stretch justify-between gap-2 border-t border-ink-700 bg-ink-900 px-1.5 text-[11px] text-ink-500 select-none">
      {/* Left cluster */}
      <div className="flex min-w-0 items-stretch gap-0.5">
        {/* Engine state */}
        {engineStatus === "error" ? (
          <button onClick={onRetry} className="flex items-center gap-1 px-1.5 text-err-400 hover:text-err-300" title="Engine failed — click to retry">
            <IconAlertTriangle size={11} />
            <span className="hidden sm:inline">engine error</span>
            <span className="font-mono text-[10px]">retry</span>
          </button>
        ) : engineStatus === "connecting" ? (
          <div className="flex items-center gap-1 px-1.5 text-info-400">
            <IconLoader2 size={11} className="animate-spin" />
            <span className="hidden sm:inline">engine connecting</span>
          </div>
        ) : (
          <div className="flex items-center gap-1 px-1.5 text-ink-500">
            <IconPlugConnected size={11} className={engineStatus === "connected" ? "text-accent-400" : ""} />
            <span className="hidden sm:inline">engine</span>
            <IconCheck size={10} className={engineStatus === "connected" ? "text-accent-400" : "text-ink-600"} />
          </div>
        )}

        {/* Context usage bar */}
        <div className="flex items-center gap-1.5 px-1.5">
          <span className="hidden text-ink-600 md:inline">context</span>
          <div className="h-[3px] w-16 overflow-hidden rounded-full bg-ink-700">
            <div
              className={`h-full rounded-full transition-all ${over90 ? "bg-err-500/80" : "bg-accent-500/80"}`}
              style={{ width: `${Math.min(100, Math.max(0, contextUsage ?? 0))}%` }}
            />
          </div>
          <span className={`font-mono ${over90 ? "text-err-400" : "text-ink-500"}`}>
            {contextUsage !== null ? `${Math.round(contextUsage)}%` : "–"}
          </span>
        </div>
      </div>

      {/* Right cluster (reserved for future status items) */}
      <div className="flex min-w-0 items-stretch gap-0.5" />
    </footer>
  );
}
