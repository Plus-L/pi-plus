import { useState } from "react";
import {
  IconSparkles,
  IconFolderOpen,
  IconArrowRight,
  IconClock,
  IconBolt,
  IconBook2,
} from "@tabler/icons-react";

interface Props {
  onNewSession: (cwd: string) => void;
}

const RECENT_DIRS = [
  { path: "D:\\WorkSpace\\Project\\AI\\pi-plus-desk", when: "2h ago" },
  { path: "D:\\WorkSpace\\Project\\AI\\pi-desk-gui", when: "yesterday" },
  { path: "D:\\WorkSpace\\Project\\python\\hermes-agent", when: "3d ago" },
];

const SUGGESTIONS = [
  { icon: <IconBolt size={14} />, label: "Fix a bug", prompt: "Look at the failing tests and fix the root cause" },
  { icon: <IconSparkles size={14} />, label: "Add a feature", prompt: "Implement a new feature based on the codebase" },
  { icon: <IconBook2 size={14} />, label: "Explain code", prompt: "Explain how this codebase is organized" },
];

/**
 * Home / empty state. Shown when there is no active conversation yet
 * (t3code DraftHeroHeadline pattern): pick a working directory, see
 * recent dirs, quick-start prompts.
 */
export function HomePage({ onNewSession }: Props): React.JSX.Element {
  const [cwd, setCwd] = useState("");

  return (
    <div className="flex flex-1 flex-col items-center justify-center overflow-y-auto px-6 py-10">
      <div className="w-full max-w-[560px]">
        {/* Brand */}
        <div className="mb-8 text-center">
          <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-neutral-100 text-neutral-900">
            <IconSparkles size={20} strokeWidth={2} />
          </div>
          <h1 className="text-xl font-semibold tracking-tight text-neutral-100">Start working with pi</h1>
          <p className="mt-1 text-[13px] text-neutral-500">
            Pick a directory, then ask pi to fix, build, or explain.
          </p>
        </div>

        {/* Directory input */}
        <div className="flex items-center gap-2 rounded-xl border border-neutral-800 bg-[#12151b] p-2 transition-colors focus-within:border-neutral-600">
          <IconFolderOpen size={16} className="ml-1 shrink-0 text-neutral-500" />
          <input
            value={cwd}
            onChange={(e) => setCwd(e.target.value)}
            placeholder="Open a project directory…"
            className="flex-1 bg-transparent px-1 py-1.5 font-mono text-[13px] text-neutral-200 outline-none placeholder:text-neutral-600"
            onKeyDown={(e) => {
              if (e.key === "Enter" && cwd.trim()) onNewSession(cwd.trim());
            }}
          />
          <button
            onClick={() => cwd.trim() && onNewSession(cwd.trim())}
            disabled={!cwd.trim()}
            className="flex h-8 items-center gap-1 rounded-lg bg-neutral-100 px-3 text-[12px] font-medium text-neutral-900 transition-all hover:bg-neutral-300 disabled:opacity-40 active:scale-95"
          >
            Start
            <IconArrowRight size={13} />
          </button>
        </div>

        {/* Recent directories */}
        <div className="mt-6">
          <div className="mb-2 flex items-center gap-1.5 text-[10px] font-medium tracking-widest text-neutral-500 uppercase">
            <IconClock size={11} /> Recent
          </div>
          <div className="overflow-hidden rounded-lg border border-neutral-800">
            {RECENT_DIRS.map((d, i) => (
              <button
                key={d.path}
                onClick={() => onNewSession(d.path)}
                className={`flex w-full items-center gap-2 px-3 py-2.5 text-left transition-colors hover:bg-neutral-800/40 ${
                  i > 0 ? "border-t border-neutral-800/70" : ""
                }`}
              >
                <IconFolderOpen size={14} className="shrink-0 text-neutral-500" />
                <span className="truncate font-mono text-[12px] text-neutral-300">{d.path}</span>
                <span className="ml-auto shrink-0 text-[11px] text-neutral-500">{d.when}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Quick start suggestions */}
        <div className="mt-6 grid grid-cols-3 gap-2">
          {SUGGESTIONS.map((s) => (
            <button
              key={s.label}
              className="flex flex-col items-start gap-1.5 rounded-lg border border-neutral-800 p-3 text-left transition-colors hover:border-neutral-600 hover:bg-neutral-800/30"
            >
              <span className="text-neutral-400">{s.icon}</span>
              <span className="text-[12px] font-medium text-neutral-200">{s.label}</span>
              <span className="text-[11px] leading-snug text-neutral-500">{s.prompt}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}