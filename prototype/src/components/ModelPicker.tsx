import { useState } from "react";
import { IconX, IconSearch, IconChevronDown, IconBrain, IconPlus } from "@tabler/icons-react";

export interface ModelOption {
  provider: string;
  models: { id: string; label: string; context: string }[];
}

interface Props {
  open: boolean;
  onClose: () => void;
  currentModel: string;
  onSelect: (model: string) => void;
  options: ModelOption[];
  thinkingLevel: string;
  onThinkingChange: (level: string) => void;
}

const THINKING_LEVELS = [
  { id: "off", label: "Off", desc: "No reasoning" },
  { id: "low", label: "Low", desc: "Minimal reasoning" },
  { id: "medium", label: "Medium", desc: "Balanced" },
  { id: "high", label: "High", desc: "Deep reasoning" },
  { id: "max", label: "Max", desc: "Maximum reasoning" },
];

/**
 * Model picker dialog — hermes ModelPickerDialog pattern: a dialog with a
 * cmdk-style search box and provider-grouped model list. Adds a thinking
 * (effort) selector, mirroring the model + effort pairing.
 */
export function ModelPicker({
  open,
  onClose,
  currentModel,
  onSelect,
  options,
  thinkingLevel,
  onThinkingChange,
}: Props): React.JSX.Element | null {
  const [search, setSearch] = useState("");

  if (!open) return null;

  const q = search.trim().toLowerCase();
  const current = options
    .flatMap((p) => p.models)
    .find((m) => m.id === currentModel);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
      <div className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-neutral-800 bg-[#0f1115] shadow-2xl">
        {/* Header */}
        <div className="border-b border-neutral-800 px-4 py-3">
          <div className="flex items-center justify-between">
            <h2 className="text-[14px] font-medium text-neutral-100">Select model</h2>
            <button
              onClick={onClose}
              className="flex h-6 w-6 items-center justify-center rounded text-neutral-500 hover:bg-neutral-800 hover:text-neutral-200"
            >
              <IconX size={14} />
            </button>
          </div>
          <p className="mt-0.5 font-mono text-[11px] text-neutral-500">
            current: {current?.label ?? currentModel}
          </p>
        </div>

        {/* Search */}
        <div className="flex items-center gap-2 border-b border-neutral-800 px-3 py-2">
          <IconSearch size={13} className="shrink-0 text-neutral-500" />
          <input
            autoFocus
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search models…"
            className="w-full bg-transparent text-[12px] text-neutral-200 outline-none placeholder:text-neutral-600"
          />
        </div>

        {/* Model list, grouped by provider */}
        <div className="flex-1 overflow-y-auto py-1">
          {options.map((group) => {
            const models = group.models.filter(
              (m) => !q || m.id.toLowerCase().includes(q) || m.label.toLowerCase().includes(q),
            );
            if (models.length === 0) return null;
            return (
              <div key={group.provider}>
                <div className="px-4 pt-3 pb-1 text-[10px] font-medium tracking-widest text-neutral-600 uppercase">
                  {group.provider}
                </div>
                {models.map((m) => (
                  <button
                    key={m.id}
                    onClick={() => {
                      onSelect(m.id);
                      onClose();
                    }}
                    className={`flex w-full items-center gap-2 px-4 py-2 text-left transition-colors hover:bg-neutral-800/40 ${
                      m.id === currentModel ? "bg-neutral-800/40" : ""
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className={`text-[13px] ${m.id === currentModel ? "text-neutral-100" : "text-neutral-300"}`}>
                        {m.label}
                      </div>
                      <div className="text-[11px] text-neutral-600">{m.context} context</div>
                    </div>
                    {m.id === currentModel && <span className="text-[11px] text-emerald-400">✓</span>}
                  </button>
                ))}
              </div>
            );
          })}
          {options.every((g) => g.models.filter((m) => !q || m.id.toLowerCase().includes(q)).length === 0) && (
            <div className="px-4 py-6 text-center text-[12px] text-neutral-600">No models match “{search}”</div>
          )}
        </div>

        {/* Footer: thinking level (effort) + add provider */}
        <div className="border-t border-neutral-800 p-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <IconBrain size={13} className="text-neutral-500" />
              <span className="text-[12px] text-neutral-300">Thinking effort</span>
              <div className="relative">
                <select
                  value={thinkingLevel}
                  onChange={(e) => onThinkingChange(e.target.value)}
                  className="appearance-none rounded-md border border-neutral-800 bg-[#0f1115] py-1 pr-6 pl-2 text-[12px] text-neutral-200 outline-none hover:border-neutral-600"
                >
                  {THINKING_LEVELS.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.label}
                    </option>
                  ))}
                </select>
                <IconChevronDown size={11} className="pointer-events-none absolute top-1/2 right-1.5 -translate-y-1/2 text-neutral-500" />
              </div>
            </div>
            <button className="flex items-center gap-1 rounded-md px-2 py-1 text-[11px] text-neutral-500 transition-colors hover:bg-neutral-800 hover:text-neutral-200">
              <IconPlus size={12} /> Add provider
            </button>
          </div>
          <div className="mt-1.5 pl-5 text-[11px] text-neutral-600">
            {THINKING_LEVELS.find((l) => l.id === thinkingLevel)?.desc}
          </div>
        </div>
      </div>
    </div>
  );
}