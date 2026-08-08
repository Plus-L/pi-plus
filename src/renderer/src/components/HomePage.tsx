import { useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { IconFolderOpen, IconArrowUpRight, IconClock, IconBolt, IconWand, IconBook2 } from "@tabler/icons-react";

interface Props {
  onNewSession: (cwd: string) => void;
  recentDirs: string[];
  /** Current engine cwd (used by suggestion buttons). */
  cwd: string;
  engineReady: boolean;
}

const SUGGESTIONS = [
  { icon: <IconBolt size={15} strokeWidth={1.75} />, label: "Fix a bug", prompt: "Look at failing tests, find the root cause" },
  { icon: <IconWand size={15} strokeWidth={1.75} />, label: "Add a feature", prompt: "Implement something new in this repo" },
  { icon: <IconBook2 size={15} strokeWidth={1.75} />, label: "Explain code", prompt: "Walk me through how this codebase works" },
];

/**
 * Home / empty state — t3code DraftHeroHeadline pattern: the directory picker
 * is the hero action; recent dirs + quick-start prompts support it.
 * Visual language: editorial calm. One accent glow, tight display type,
 * hairline borders, quiet staggered entrance.
 */
export function HomePage({ onNewSession, recentDirs, cwd, engineReady }: Props): React.JSX.Element {
  const [dir, setDir] = useState("");
  const reduceMotion = useReducedMotion();
  /** Reduced motion (or headless QA): render final state immediately. */
  const enter = (delay: number) =>
    reduceMotion
      ? {}
      : {
          initial: { opacity: 0, y: 14 },
          animate: { opacity: 1, y: 0 },
          transition: { duration: 0.5, delay, ease: [0.16, 1, 0.3, 1] as const },
        };

  return (
    <div className="relative flex flex-1 flex-col items-center justify-center overflow-y-auto px-6 py-10">
      {/* Ambient depth — fixed-feel layer, never intercepts input */}
      <div className="ambient-glow" aria-hidden />

      <div className="relative w-full max-w-[560px]">
        {/* Hero: brand mark + tight display type */}
        <motion.div className="mb-9 text-center" {...enter(0)}>
          <div className="mx-auto mb-5 flex h-12 w-12 items-center justify-center rounded-xl border border-ink-700 bg-ink-850/80 text-[22px] font-medium text-ink-100 shadow-[0_1px_0_rgba(255,255,255,0.05)_inset]">
            π
          </div>
          <h1 className="text-[26px] font-semibold leading-[1.15] tracking-[-0.02em] text-ink-100">
            Where should we start?
          </h1>
          <p className="mx-auto mt-2.5 max-w-[420px] text-[13px] leading-relaxed text-ink-500">
            Point pi at a project. It reads the code first, then fixes, builds, or explains on your word.
          </p>
        </motion.div>

        {/* Directory input — the hero action */}
        <motion.div
          {...enter(0.08)}
          className="flex items-center gap-2 rounded-xl border border-ink-700 bg-ink-850 p-1.5 shadow-[0_1px_0_rgba(255,255,255,0.04)_inset,0_12px_32px_rgba(0,0,0,0.22)] transition-colors focus-within:border-ink-500"
        >
          <IconFolderOpen size={16} className="ml-2 shrink-0 text-ink-500" />
          <input
            value={dir}
            onChange={(e) => setDir(e.target.value)}
            placeholder="D:\path\to\project"
            className="flex-1 bg-transparent px-1 py-1.5 font-mono text-[13px] text-ink-200 caret-accent-400 outline-none placeholder:text-ink-600"
            onKeyDown={(e) => {
              if (e.key === "Enter" && dir.trim()) onNewSession(dir.trim());
            }}
          />
          <button
            onClick={() => dir.trim() && onNewSession(dir.trim())}
            disabled={!dir.trim()}
            className="flex h-8 items-center gap-1.5 rounded-lg bg-ink-100 px-3.5 text-[12px] font-medium text-ink-900 transition-all hover:bg-white active:scale-[0.97] disabled:opacity-40"
          >
            Start
            <IconArrowUpRight size={13} />
          </button>
        </motion.div>

        {/* Recent directories */}
        {recentDirs.length > 0 && (
          <motion.div className="mt-8" {...enter(0.16)}>
            <div className="mb-2 flex items-center gap-1.5 px-1 text-[10px] font-medium tracking-widest text-ink-600 uppercase">
              <IconClock size={11} /> Recent
            </div>
            <div className="overflow-hidden rounded-lg border border-ink-700 bg-ink-900/40">
              {recentDirs.map((d, i) => (
                <button
                  key={d}
                  onClick={() => onNewSession(d)}
                  className={`group flex w-full items-center gap-2.5 px-3 py-2.5 text-left transition-colors hover:bg-ink-700/40 ${
                    i > 0 ? "border-t border-ink-700/60" : ""
                  }`}
                >
                  <IconFolderOpen size={14} className="shrink-0 text-ink-600 transition-colors group-hover:text-ink-400" />
                  <span className="truncate font-mono text-[12px] text-ink-300 transition-colors group-hover:text-ink-100">
                    {d}
                  </span>
                </button>
              ))}
            </div>
          </motion.div>
        )}

        {/* Quick start prompts */}
        <motion.div className="mt-8" {...enter(0.24)}>
          <div className="mb-2 px-1 text-[10px] font-medium tracking-widest text-ink-600 uppercase">Try</div>
          <div className="grid grid-cols-3 gap-2">
            {SUGGESTIONS.map((s) => (
              <button
                key={s.label}
                disabled={!engineReady}
                onClick={() => cwd && onNewSession(cwd)}
                className="group flex flex-col items-start gap-1.5 rounded-lg border border-ink-700 bg-ink-900/40 p-3 text-left transition-all duration-200 hover:-translate-y-px hover:border-ink-600 hover:bg-ink-800/50 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <span className="text-ink-500 transition-colors group-hover:text-accent-400">{s.icon}</span>
                <span className="text-[12px] font-medium text-ink-200">{s.label}</span>
                <span className="text-[11px] leading-snug text-ink-600">{s.prompt}</span>
              </button>
            ))}
          </div>
        </motion.div>
      </div>
    </div>
  );
}
