import { IconSettings, IconChevronDown, IconPlugConnected } from "@tabler/icons-react";

interface Props {
  model: string;
  onModelChange: (m: string) => void;
  models: string[];
  contextUsed: number; // 0-100
  onOpenSettings: () => void;
}

/**
 * Bottom status bar (t3code/hermes don't have a dedicated one, but the user
 * asked for a bottom bar to carry content). Holds: engine status, model
 * picker, context-window meter, settings entry.
 */
export function StatusBar({ model, onModelChange, models, contextUsed, onOpenSettings }: Props): React.JSX.Element {
  const over90 = contextUsed > 90;

  return (
    <footer className="flex h-9 shrink-0 items-center gap-3 border-t border-neutral-800 bg-[#0f1115] px-3">
      {/* Engine status */}
      <div className="flex items-center gap-1.5 text-[11px] text-neutral-400">
        <IconPlugConnected size={13} className="text-emerald-400" />
        <span className="hidden sm:inline">pi engine</span>
        <span className="text-emerald-400">connected</span>
      </div>

      <div className="mx-1 h-4 w-px bg-neutral-800" />

      {/* Context window usage */}
      <div className="flex items-center gap-2">
        <span className="hidden text-[11px] text-neutral-500 lg:inline">context</span>
        <div className="h-1 w-24 overflow-hidden rounded-full bg-neutral-800">
          <div
            className={`h-full rounded-full transition-all ${over90 ? "bg-red-500/80" : "bg-emerald-500/80"}`}
            style={{ width: `${contextUsed}%` }}
          />
        </div>
        <span className={`font-mono text-[11px] ${over90 ? "text-red-400" : "text-neutral-400"}`}>
          {Math.round(contextUsed)}%
        </span>
      </div>

      {/* Model picker */}
      <div className="flex items-center gap-1">
        <span className="hidden text-[11px] text-neutral-500 md:inline">model</span>
        <div className="relative">
          <select
            value={model}
            onChange={(e) => onModelChange(e.target.value)}
            className="appearance-none rounded-md border border-neutral-800 bg-[#0f1115] py-1 pr-6 pl-2 text-[11px] text-neutral-300 outline-none transition-colors hover:border-neutral-600 focus:border-neutral-500"
          >
            {models.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
          <IconChevronDown
            size={12}
            className="pointer-events-none absolute top-1/2 right-1.5 -translate-y-1/2 text-neutral-500"
          />
        </div>
      </div>

      <div className="flex-1" />

      {/* Settings entry */}
      <button
        onClick={onOpenSettings}
        className="flex items-center gap-1.5 rounded-md px-2 py-1 text-[11px] text-neutral-400 transition-colors hover:bg-neutral-800 hover:text-neutral-200"
      >
        <IconSettings size={13} />
        <span className="hidden sm:inline">Settings</span>
      </button>
    </footer>
  );
}