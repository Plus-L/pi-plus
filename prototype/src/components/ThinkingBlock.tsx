import { useState } from "react";
import { IconChevronDown, IconBrain } from "@tabler/icons-react";
import { motion, AnimatePresence } from "motion/react";

interface Props {
  text: string;
  /** When true, thinking is still streaming (pulsing dot). */
  active?: boolean;
}

/**
 * Collapsible reasoning block. Default collapsed. Sits ABOVE the visible
 * reply so users can distinguish thinking from the actual answer.
 */
export function ThinkingBlock({ text, active }: Props): React.JSX.Element {
  const [open, setOpen] = useState(false);

  return (
    <div className="mb-2 overflow-hidden rounded-lg border border-neutral-800/70 bg-neutral-900/40">
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center gap-2 px-3 py-2 text-left"
      >
        <IconBrain size={14} className="shrink-0 text-neutral-500" />
        <span className="text-[12px] font-medium text-neutral-400">Thinking</span>
        {active && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />}
        <motion.span
          animate={{ rotate: open ? 180 : 0 }}
          transition={{ duration: 0.15 }}
          className="ml-auto text-neutral-500"
        >
          <IconChevronDown size={14} />
        </motion.span>
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="overflow-hidden"
          >
            <p className="border-t border-neutral-800/70 px-3 py-2 text-[12px] leading-relaxed text-neutral-500 italic">
              {text}
            </p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}