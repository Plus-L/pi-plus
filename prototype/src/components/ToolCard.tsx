import { useState } from "react";
import { IconChevronDown, IconFileText, IconTerminal2, IconSearch, IconPencil } from "@tabler/icons-react";
import { motion, AnimatePresence } from "motion/react";
import type { MockTool } from "../mock";

const TOOL_META: Record<MockTool["name"], { icon: React.JSX.Element; color: string }> = {
  read: { icon: <IconFileText size={13} />, color: "text-sky-400" },
  write: { icon: <IconPencil size={13} />, color: "text-violet-400" },
  edit: { icon: <IconPencil size={13} />, color: "text-violet-400" },
  bash: { icon: <IconTerminal2 size={13} />, color: "text-amber-400" },
  grep: { icon: <IconSearch size={13} />, color: "text-sky-400" },
};

/**
 * Collapsible tool-call card. Collapsed: one-line summary (name + args).
 * Expanded: full output. Status color on the left rail.
 */
export function ToolCard({ tool }: { tool: MockTool }): React.JSX.Element {
  const [open, setOpen] = useState(false);
  const meta = TOOL_META[tool.name];
  const statusColor = tool.status === "error" ? "text-red-400" : tool.status === "running" ? "text-amber-400" : "text-emerald-400";

  return (
    <div className="mb-1.5 overflow-hidden rounded-lg border border-neutral-800/70 bg-[#0d0f13]">
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center gap-2 px-3 py-1.5 text-left"
      >
        <span className={meta.color}>{meta.icon}</span>
        <span className="font-mono text-[12px] text-neutral-300">{tool.name}</span>
        <span className="truncate font-mono text-[11px] text-neutral-500">{tool.args}</span>
        <span className="ml-auto flex shrink-0 items-center gap-1.5">
          {tool.status === "running" && <span className="h-1 w-1 animate-pulse rounded-full bg-amber-400" />}
          <span className={`text-[11px] ${statusColor}`}>
            {tool.status === "done" ? "✓" : tool.status === "error" ? "✗" : "…"}
          </span>
          <motion.span
            animate={{ rotate: open ? 180 : 0 }}
            transition={{ duration: 0.15 }}
            className="text-neutral-600"
          >
            <IconChevronDown size={13} />
          </motion.span>
        </span>
      </button>
      <AnimatePresence initial={false}>
        {open && tool.output && (
          <motion.pre
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.15, ease: [0.16, 1, 0.3, 1] }}
            className="max-h-72 overflow-auto border-t border-neutral-800/70 px-3 py-2 font-mono text-[11px] leading-relaxed whitespace-pre-wrap text-neutral-400"
          >
            {tool.output}
          </motion.pre>
        )}
      </AnimatePresence>
    </div>
  );
}