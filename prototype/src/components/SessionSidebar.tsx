import { IconPlus, IconSparkles, IconStack2 } from "@tabler/icons-react";
import { MOCK_SESSIONS, type MockSession } from "../mock";

interface Props {
  activeId: string;
  onSelect: (s: MockSession) => void;
  model: string;
  onModelChange: (m: string) => void;
  models: string[];
}

export function SessionSidebar({ activeId, onSelect, model, onModelChange, models }: Props): React.JSX.Element {
  return (
    <aside className="flex h-full w-64 shrink-0 flex-col border-r border-neutral-800 bg-[#0f1115]">
      {/* Brand + new session */}
      <div className="flex items-center justify-between px-4 pt-4 pb-3">
        <div className="flex items-center gap-2">
          <div className="flex h-6 w-6 items-center justify-center rounded-md bg-neutral-100 text-neutral-900">
            <IconSparkles size={14} strokeWidth={2} />
          </div>
          <span className="text-sm font-medium tracking-tight text-neutral-100">pi Desk</span>
        </div>
        <button
          className="flex h-7 w-7 items-center justify-center rounded-md text-neutral-400 transition-colors hover:bg-neutral-800 hover:text-neutral-100"
          title="New session"
        >
          <IconPlus size={16} />
        </button>
      </div>

      {/* Session list */}
      <div className="flex-1 overflow-y-auto px-2">
        <div className="px-2 pb-1 text-[10px] font-medium tracking-widest text-neutral-500 uppercase">Sessions</div>
        {MOCK_SESSIONS.map((s) => (
          <button
            key={s.id}
            onClick={() => onSelect(s)}
            className={`group mb-0.5 flex w-full flex-col rounded-md px-2 py-2 text-left transition-colors ${
              s.id === activeId ? "bg-neutral-800/80" : "hover:bg-neutral-800/40"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-[13px] text-neutral-200">{s.title}</span>
              <span className="shrink-0 text-[10px] text-neutral-500">{s.time}</span>
            </div>
            <div className="mt-0.5 flex items-center gap-1 text-[11px] text-neutral-500">
              <IconStack2 size={11} />
              <span className="truncate">{s.messages.length} messages</span>
            </div>
          </button>
        ))}
      </div>

      {/* Model picker + context meter */}
      <div className="border-t border-neutral-800 p-3">
        <label className="mb-1 block text-[10px] font-medium tracking-widest text-neutral-500 uppercase">
          Model
        </label>
        <select
          value={model}
          onChange={(e) => onModelChange(e.target.value)}
          className="w-full rounded-md border border-neutral-800 bg-[#0f1115] px-2 py-1.5 text-[13px] text-neutral-200 outline-none focus:border-neutral-600"
        >
          {models.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
        {/* Context window usage */}
        <div className="mt-3">
          <div className="mb-1 flex items-center justify-between text-[11px] text-neutral-500">
            <span>Context window</span>
            <span>43%</span>
          </div>
          <div className="h-1 overflow-hidden rounded-full bg-neutral-800">
            <div className="h-full rounded-full bg-emerald-500/80" style={{ width: "43%" }} />
          </div>
        </div>
      </div>
    </aside>
  );
}