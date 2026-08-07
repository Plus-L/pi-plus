import { IconPlugConnected, IconBrain } from "@tabler/icons-react";

interface Props {
  model: string;
  onOpenModelPicker: () => void;
  contextUsed: number;
}

/**
 * Bottom status bar — hermes StatusbarControls pattern: slim 20px bar,
 * left cluster + right cluster, 11px muted text, hover to activate.
 * Model opens the picker dialog (hermes ModelPickerDialog).
 */
export function StatusBar({ model, onOpenModelPicker, contextUsed }: Props): React.JSX.Element {
  const over90 = contextUsed > 90;

  return (
    <footer className="flex h-5 shrink-0 items-stretch justify-between gap-2 border-t border-neutral-800 bg-[#0f1115] px-1.5 text-[11px] text-neutral-500 select-none">
      {/* Left cluster */}
      <div className="flex min-w-0 items-stretch gap-0.5">
        <div className="flex items-center gap-1 px-1.5 text-neutral-500">
          <IconPlugConnected size={11} className="text-emerald-400" />
          <span className="hidden sm:inline">engine</span>
          <span className="text-emerald-400">✓</span>
        </div>
        <div className="flex items-center gap-1.5 px-1.5">
          <span className="hidden text-neutral-600 md:inline">context</span>
          <div className="h-[3px] w-16 overflow-hidden rounded-full bg-neutral-800">
            <div
              className={`h-full rounded-full transition-all ${over90 ? "bg-red-500/80" : "bg-emerald-500/80"}`}
              style={{ width: `${contextUsed}%` }}
            />
          </div>
          <span className={`font-mono ${over90 ? "text-red-400" : "text-neutral-500"}`}>
            {Math.round(contextUsed)}%
          </span>
        </div>
      </div>

      {/* Right cluster: model (opens dialog) */}
      <div className="flex min-w-0 items-stretch gap-0.5">
        <button
          onClick={onOpenModelPicker}
          className="flex items-center gap-1 px-1.5 transition-colors hover:bg-neutral-800 hover:text-neutral-200"
          title="Select model"
        >
          <IconBrain size={11} />
          <span className="max-w-[160px] truncate font-mono">{model}</span>
        </button>
      </div>
    </footer>
  );
}