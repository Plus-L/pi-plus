import { useState, useRef, useEffect } from "react";
import {
  IconSettings,
  IconChevronDown,
  IconPlugConnected,
  IconBrain,
  IconCircleCheck,
} from "@tabler/icons-react";

interface Props {
  model: string;
  onModelChange: (m: string) => void;
  models: string[];
  contextUsed: number;
  onOpenSettings: () => void;
}

/**
 * Bottom status bar — hermes StatusbarControls pattern: a slim 20px bar,
 * left cluster + right cluster, text-secondary 11px items, hover states.
 * Not a chunky toolbar: items are quiet until hovered.
 */
export function StatusBar({ model, onModelChange, models, contextUsed, onOpenSettings }: Props): React.JSX.Element {
  const [modelMenuOpen, setModelMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const over90 = contextUsed > 90;

  useEffect(() => {
    if (!modelMenuOpen) return;
    const onClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setModelMenuOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, [modelMenuOpen]);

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
          <span className={`font-mono ${over90 ? "text-red-400" : "text-neutral-500"}`}>{Math.round(contextUsed)}%</span>
        </div>
      </div>

      {/* Right cluster */}
      <div className="flex min-w-0 items-stretch gap-0.5">
        {/* Model picker as a quiet dropdown menu (hermes menu-item style) */}
        <div ref={menuRef} className="relative">
          <button
            onClick={() => setModelMenuOpen((v) => !v)}
            className="flex h-full items-center gap-1 px-1.5 transition-colors hover:bg-neutral-800 hover:text-neutral-200"
            title="Model"
          >
            <IconBrain size={11} />
            <span className="max-w-[130px] truncate font-mono">{model}</span>
            <IconChevronDown size={10} className={modelMenuOpen ? "rotate-180" : ""} />
          </button>
          {modelMenuOpen && (
            <div className="absolute right-0 bottom-full z-50 mb-1 w-56 overflow-hidden rounded-lg border border-neutral-800 bg-[#12151b] py-1 shadow-2xl">
              <div className="px-3 pt-1.5 pb-1 text-[10px] font-medium tracking-widest text-neutral-600 uppercase">
                Model
              </div>
              {models.map((m) => (
                <button
                  key={m}
                  onClick={() => {
                    onModelChange(m);
                    setModelMenuOpen(false);
                  }}
                  className={`flex w-full items-center gap-2 px-3 py-1.5 text-left text-[12px] transition-colors hover:bg-neutral-800 ${
                    m === model ? "text-neutral-100" : "text-neutral-400"
                  }`}
                >
                  <IconCircleCheck size={12} className={m === model ? "text-emerald-400" : "text-transparent"} />
                  <span className="truncate font-mono">{m}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Settings */}
        <button
          onClick={onOpenSettings}
          className="flex h-full items-center gap-1 px-1.5 transition-colors hover:bg-neutral-800 hover:text-neutral-200"
          title="Settings"
        >
          <IconSettings size={11} />
          <span className="hidden sm:inline">Settings</span>
        </button>
      </div>
    </footer>
  );
}