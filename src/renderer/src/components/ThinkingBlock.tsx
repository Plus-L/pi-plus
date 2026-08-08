import { useState } from "react";
import { IconChevronRight, IconBrain } from "@tabler/icons-react";
import { motion, AnimatePresence } from "motion/react";

interface Props {
  text: string;
  /** When true, thinking is still streaming (pulsing dot). */
  active?: boolean;
}

/**
 * Collapsible reasoning block. Default collapsed. Sits ABOVE the visible
 * reply so users can distinguish thinking from the actual answer.
 * Rendered as a quiet left-ruled quote, not a card: thinking is metadata,
 * not content.
 */
export function ThinkingBlock({ text, active }: Props): React.JSX.Element {
  const [open, setOpen] = useState(false);

  return (
    <div className="mb-3 max-w-[85%] border-l-2 border-ink-700/80 pl-3">
      <button
        onClick={() => setOpen((v) => !v)}
        className="group flex w-full items-center gap-1.5 py-0.5 text-left"
      >
        <IconBrain size={13} className="shrink-0 text-ink-600 transition-colors group-hover:text-ink-400" />
        <span className="text-[12px] text-ink-500 transition-colors group-hover:text-ink-300">Thinking</span>
        {active && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent-400" />}
        <motion.span
          animate={{ rotate: open ? 90 : 0 }}
          transition={{ duration: 0.15 }}
          className="text-ink-600 transition-colors group-hover:text-ink-400"
        >
          <IconChevronRight size={12} />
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
            <p className="pt-1 pb-0.5 text-[12px] leading-relaxed text-ink-500 italic">{text}</p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
