import { useState } from "react";
import { IconFolderOpen, IconArrowRight, IconClock, IconBolt, IconSparkles, IconBook2 } from "@tabler/icons-react";

interface Props {
  onNewSession: (cwd: string) => void;
}

const RECENT_DIRS = [
  { path: "D:\\WorkSpace\\Project\\AI\\pi-plus-desk", when: "2h ago" },
  { path: "D:\\WorkSpace\\Project\\AI\\pi-desk-gui", when: "yesterday" },
  { path: "D:\\WorkSpace\\Project\\python\\hermes-agent", when: "3d ago" },
];

const SUGGESTIONS = [
  { icon: <IconBolt size={14} />, label: "Fix a bug", prompt: "Look at failing tests, find the root cause" },
  { icon: <IconSparkles size={14} />, label: "Add a feature", prompt: "Implement something new in this repo" },
  { icon: <IconBook2 size={14} />, label: "Explain code", prompt: "Walk me through how this codebase works" },
];

/**
 * Home / empty state — t3code DraftHeroHeadline pattern: the directory picker
 * is the hero action; recent dirs + quick-start prompts support it.
 */
export function HomePage({ onNewSession }: Props): React.JSX.Element {
  const [cwd, setCwd] = useState("");

  return (
    <div className="flex flex-1 flex-col items-center justify-center overflow-y-auto px-6 py-10">
      <div className="w-full max-w-[560px]">
        {/* Hero headline */}
        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 flex h-11 w-11 items-center justify-center rounded-xl border border-neutral-800 bg-neutral-900/60">
            <IconSparkles size={20} strokeWidth={1.75} className="text-neutral-300" />
          </div>
          <h1 className="text-[22px] font-semibold tracking-tight text-neutral-100">Where should we start?</h1>
          <p className="mt-2 text-[13px] leading-relaxed text-neutral-500">
            Point pi at a project — it will read the code, then fix, build, or explain on your word.
          </p>
        </div>

        {/* Directory input — the hero action */}
        <div className="flex items-center gap-2 rounded-xl border border-neutral-800 bg-[#12151b] p-1.5 transition-colors focus-within:border-neutral-500">
          <IconFolderOpen size={16} className="ml-1.5 shrink-0 text-neutral-500" />
          <input
            value={cwd}
            onChange={(e) => setCwd(e.target.value)}
            placeholder="D:\path\to\project"
            className="flex-1 bg-transparent px-1 py-1.5 font-mono text-[13px] text-neutral-200 outline-none placeholder:text-neutral-600"
            onKeyDown={(e) => {
              if (e.key === "Enter" && cwd.trim()) onNewSession(cwd.trim());
            }}
          />
          <button
            onClick={() => cwd.trim() && onNewSession(cwd.trim())}
            disabled={!cwd.trim()}
            className="flex h-8 items-center gap-1 rounded-lg bg-neutral-100 px-3.5 text-[12px] font-medium text-neutral-900 transition-all hover:bg-neutral-300 active:scale-95 disabled:opacity-40"
          >
            Start
            <IconArrowRight size={13} />
          </button>
        </div>

        {/* Recent directories */}
        <div className="mt-7">
          <div className="mb-2 flex items-center gap-1.5 px-1 text-[10px] font-medium tracking-widest text-neutral-600 uppercase">
            <IconClock size={11} /> Recent
          </div>
          <div className="overflow-hidden rounded-lg border border-neutral-800">
            {RECENT_DIRS.map((d, i) => (
              <button
                key={d.path}
                onClick={() => onNewSession(d.path)}
                className={`flex w-full items-center gap-2.5 px-3 py-2.5 text-left transition-colors hover:bg-neutral-800/40 ${
                  i > 0 ? "border-t border-neutral-800/60" : ""
                }`}
              >
                <IconFolderOpen size={14} className="shrink-0 text-neutral-600" />
                <span className="truncate font-mono text-[12px] text-neutral-300">{d.path}</span>
                <span className="ml-auto shrink-0 text-[11px] text-neutral-600">{d.when}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Quick start prompts */}
        <div className="mt-7">
          <div className="mb-2 px-1 text-[10px] font-medium tracking-widest text-neutral-600 uppercase">Try</div>
          <div className="grid grid-cols-3 gap-2">
            {SUGGESTIONS.map((s) => (
              <button
                key={s.label}
                className="flex flex-col items-start gap-1.5 rounded-lg border border-neutral-800 p-3 text-left transition-colors hover:border-neutral-600 hover:bg-neutral-800/20"
              >
                <span className="text-neutral-500">{s.icon}</span>
                <span className="text-[12px] font-medium text-neutral-200">{s.label}</span>
                <span className="text-[11px] leading-snug text-neutral-600">{s.prompt}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}