import { useState } from "react";
import {
  IconX,
  IconSettings,
  IconPalette,
  IconBrain,
  IconStack2,
  IconKeyboard,
  IconInfoCircle,
  IconPlugConnected,
} from "@tabler/icons-react";

interface Props {
  onClose: () => void;
}

type SectionId = "general" | "appearance" | "models" | "sessions" | "keybindings" | "providers" | "about";

const SECTIONS: { id: SectionId; label: string; icon: React.JSX.Element; group: string }[] = [
  { id: "general", label: "General", icon: <IconSettings size={14} />, group: "App" },
  { id: "appearance", label: "Appearance", icon: <IconPalette size={14} />, group: "App" },
  { id: "models", label: "Models", icon: <IconBrain size={14} />, group: "App" },
  { id: "providers", label: "Providers", icon: <IconPlugConnected size={14} />, group: "App" },
  { id: "sessions", label: "Sessions", icon: <IconStack2 size={14} />, group: "Workspace" },
  { id: "keybindings", label: "Keybindings", icon: <IconKeyboard size={14} />, group: "Workspace" },
  { id: "about", label: "About", icon: <IconInfoCircle size={14} />, group: "Workspace" },
];

function SectionContent({ id }: { id: SectionId }): React.JSX.Element {
  const row = "flex items-center justify-between border-b border-neutral-800/70 px-4 py-3";
  const label = "text-[13px] text-neutral-300";
  const desc = "text-[11px] text-neutral-500 mt-0.5";

  switch (id) {
    case "appearance":
      return (
        <div>
          <div className={row}>
            <div>
              <div className={label}>Theme</div>
              <div className={desc}>Color scheme for the app</div>
            </div>
            <select className="rounded-md border border-neutral-800 bg-[#0f1115] px-2 py-1 text-[12px] text-neutral-200 outline-none">
              <option>Dark</option>
              <option>Light</option>
              <option>System</option>
            </select>
          </div>
          <div className={row}>
            <div>
              <div className={label}>Message density</div>
              <div className={desc}>How much tool detail to show by default</div>
            </div>
            <select className="rounded-md border border-neutral-800 bg-[#0f1115] px-2 py-1 text-[12px] text-neutral-200 outline-none">
              <option>Comfortable</option>
              <option>Compact</option>
            </select>
          </div>
          <div className={row}>
            <div>
              <div className={label}>Show thinking blocks</div>
              <div className={desc}>Display the agent's reasoning as collapsible sections</div>
            </div>
            <input type="checkbox" defaultChecked className="h-4 w-4 accent-neutral-200" />
          </div>
        </div>
      );
    case "models":
      return (
        <div>
          <div className={row}>
            <div>
              <div className={label}>Default model</div>
              <div className={desc}>Used when starting a new session</div>
            </div>
            <select className="rounded-md border border-neutral-800 bg-[#0f1115] px-2 py-1 text-[12px] text-neutral-200 outline-none">
              <option>deepseek-v4-pro</option>
              <option>deepseek-v4-flash</option>
              <option>glm-5.2</option>
            </select>
          </div>
          <div className={row}>
            <div>
              <div className={label}>Auto-compaction</div>
              <div className={desc}>Summarize old context when the window fills</div>
            </div>
            <input type="checkbox" defaultChecked className="h-4 w-4 accent-neutral-200" />
          </div>
          <div className={row}>
            <div>
              <div className={label}>Auto-retry</div>
              <div className={desc}>Retry failed turns automatically</div>
            </div>
            <input type="checkbox" defaultChecked className="h-4 w-4 accent-neutral-200" />
          </div>
        </div>
      );
    case "keybindings":
      return (
        <div>
          {[
            ["Send message", "⌘ Enter"],
            ["Newline", "⇧ Enter"],
            ["Abort turn", "Esc"],
            ["New session", "⌘ N"],
            ["Toggle right panel", "⌘ B"],
            ["Command palette", "⌘ K"],
            ["Focus composer", "/"],
          ].map(([k, v]) => (
            <div key={k} className={row}>
              <div className={label}>{k}</div>
              <kbd className="rounded border border-neutral-800 bg-neutral-900 px-1.5 py-0.5 font-mono text-[11px] text-neutral-300">
                {v}
              </kbd>
            </div>
          ))}
        </div>
      );
    case "sessions":
      return (
        <div>
          <div className={row}>
            <div>
              <div className={label}>Session storage</div>
              <div className={desc}>JSONL files under ~/.pi/agent/sessions</div>
            </div>
            <button className="rounded-md border border-neutral-800 px-2 py-1 text-[12px] text-neutral-300 hover:bg-neutral-800">
              Open folder
            </button>
          </div>
          <div className={row}>
            <div>
              <div className={label}>Auto-title sessions</div>
              <div className={desc}>Generate a title from the first prompt</div>
            </div>
            <input type="checkbox" defaultChecked className="h-4 w-4 accent-neutral-200" />
          </div>
        </div>
      );
    case "providers":
      return (
        <div>
          {[
            { name: "DeepSeek", api: "deepseek", status: "connected" },
            { name: "Z.ai GLM", api: "zai-coding-cn", status: "connected" },
            { name: "Local (xh_local)", api: "openai-completions", status: "connected" },
          ].map((p) => (
            <div key={p.name} className={row}>
              <div>
                <div className={label}>{p.name}</div>
                <div className={`font-mono ${desc}`}>{p.api}</div>
              </div>
              <span className="flex items-center gap-1.5 text-[11px] text-emerald-400">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                {p.status}
              </span>
            </div>
          ))}
        </div>
      );
    case "about":
      return (
        <div className="px-4 py-6 text-center">
          <div className="mx-auto mb-2 flex h-10 w-10 items-center justify-center rounded-xl bg-neutral-100 text-neutral-900">
            <IconSettings size={18} />
          </div>
          <div className="text-[14px] font-medium text-neutral-200">pi Desk</div>
          <div className="mt-0.5 font-mono text-[11px] text-neutral-500">v0.2.0 · electron 39 · react 18</div>
          <div className="mt-4 text-[11px] text-neutral-500">
            A desktop GUI for the pi coding agent.
          </div>
        </div>
      );
    default:
      return (
        <div>
          <div className={row}>
            <div>
              <div className={label}>Working directory</div>
              <div className={desc}>Where the agent runs commands</div>
            </div>
            <span className="max-w-[260px] truncate font-mono text-[12px] text-neutral-400">
              D:\WorkSpace\Project\demo
            </span>
          </div>
          <div className={row}>
            <div>
              <div className={label}>Launch on startup</div>
              <div className={desc}>Start the pi engine when the app opens</div>
            </div>
            <input type="checkbox" defaultChecked className="h-4 w-4 accent-neutral-200" />
          </div>
        </div>
      );
  }
}

/**
 * Settings — hermes OverlaySplitLayout pattern: left nav rail + right content.
 * Full-screen overlay over the app.
 */
export function SettingsOverlay({ onClose }: Props): React.JSX.Element {
  const [active, setActive] = useState<SectionId>("general");
  const groups = ["App", "Workspace"];

  return (
    <div className="fixed inset-0 z-50 flex bg-black/60 backdrop-blur-sm">
      <div className="m-auto flex h-[80%] w-[85%] max-w-[900px] overflow-hidden rounded-xl border border-neutral-800 bg-[#0f1115] shadow-2xl">
        {/* Left nav */}
        <aside className="flex w-52 shrink-0 flex-col border-r border-neutral-800 bg-[#0d0f13]">
          <div className="flex items-center justify-between px-4 py-3">
            <span className="text-[13px] font-medium text-neutral-200">Settings</span>
            <button
              onClick={onClose}
              className="flex h-6 w-6 items-center justify-center rounded text-neutral-500 hover:bg-neutral-800 hover:text-neutral-200"
            >
              <IconX size={14} />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto px-2 pb-4">
            {groups.map((g) => (
              <div key={g}>
                <div className="px-2 pt-3 pb-1 text-[10px] font-medium tracking-widest text-neutral-500 uppercase">
                  {g}
                </div>
                {SECTIONS.filter((s) => s.group === g).map((s) => (
                  <button
                    key={s.id}
                    onClick={() => setActive(s.id)}
                    className={`flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[12px] transition-colors ${
                      active === s.id
                        ? "bg-neutral-800 text-neutral-100"
                        : "text-neutral-400 hover:bg-neutral-800/40 hover:text-neutral-200"
                    }`}
                  >
                    <span className={active === s.id ? "text-emerald-400" : "text-neutral-500"}>{s.icon}</span>
                    {s.label}
                  </button>
                ))}
              </div>
            ))}
          </div>
        </aside>

        {/* Content */}
        <div className="flex-1 overflow-y-auto">
          <div className="px-6 pt-4 pb-2">
            <h2 className="text-[15px] font-medium text-neutral-100">
              {SECTIONS.find((s) => s.id === active)?.label}
            </h2>
          </div>
          <SectionContent id={active} />
        </div>
      </div>
    </div>
  );
}