import { useState } from "react";
import { IconChevronRight, IconBrain } from "@tabler/icons-react";
import { motion, AnimatePresence, useReducedMotion } from "motion/react";
import { EASE_OUT } from "../motionTokens";

interface Props {
	text: string;
	/** When true, thinking is still streaming (pulsing dot). */
	active?: boolean;
}

/**
 * Collapsible reasoning block. Default collapsed. Sits above the visible
 * reply so users can distinguish thinking from the actual answer.
 */
export function ThinkingBlock({ text, active }: Props): React.JSX.Element {
	const [open, setOpen] = useState(false);
	const reduce = useReducedMotion();

	return (
		<div className="mb-3 max-w-[85%] border-l-2 border-ink-700/80 pl-3">
			<button
				onClick={() => setOpen((v) => !v)}
				aria-expanded={open}
				className="group flex w-full items-center gap-1.5 py-0.5 text-left"
			>
				<IconBrain size={13} className="shrink-0 text-ink-600 transition-colors group-hover:text-ink-400" />
				<span className="text-[12px] text-ink-500 transition-colors group-hover:text-ink-300">Thinking</span>
				{active && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent-400" />}
				<motion.span
					animate={reduce ? undefined : { rotate: open ? 90 : 0 }}
					style={reduce && open ? { transform: "rotate(90deg)" } : undefined}
					transition={{ duration: reduce ? 0 : 0.15 }}
					className="text-ink-600 transition-colors group-hover:text-ink-400"
				>
					<IconChevronRight size={12} />
				</motion.span>
			</button>
			<AnimatePresence initial={false}>
				{open && (
					<motion.div
						initial={reduce ? false : { height: 0, opacity: 0 }}
						animate={{ height: "auto", opacity: 1 }}
						exit={reduce ? { opacity: 0 } : { height: 0, opacity: 0 }}
						transition={{ duration: reduce ? 0 : 0.18, ease: EASE_OUT }}
						className="overflow-hidden"
					>
						<p className="pt-1 pb-0.5 text-[12px] leading-relaxed text-ink-500 italic">{text}</p>
					</motion.div>
				)}
			</AnimatePresence>
		</div>
	);
}
