import { memo } from "react";
import { motion, AnimatePresence, useReducedMotion } from "motion/react";
import { IconMinimize, IconRefresh, IconStack2 } from "@tabler/icons-react";
import { hasActivity, type TurnActivity } from "../transcript";

interface Props {
	activity: TurnActivity;
}

/** Quiet, animated chips that surface what the agent is doing this instant
 *  beyond streaming text — compacting context, mid auto-retry backoff, or
 *  queued steer/follow-up messages. Without these the agent looks "stuck"
 *  while pi is actually working; this is the honesty layer over the bare
 *  working spinner.
 *
 *  Colour semantics follow the existing system (no new accent): compaction
 *  uses the emerald accent (a normal background op), retry uses the err scale
 *  (it is recovering from a failure — a truthful signal), queue is neutral. */
export function TurnActivityIndicator({ activity }: Props): React.JSX.Element | null {
	const reduce = useReducedMotion();
	if (!hasActivity(activity)) return null;

	const { compaction, retry, queued } = activity;
	// Shared enter/exit: a small rise + fade so chips read as transient status,
	// not new content. Collapses to an instant fade under reduced motion.
	const enter = reduce
		? { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 } }
		: {
				initial: { opacity: 0, y: 4, scale: 0.96 },
				animate: { opacity: 1, y: 0, scale: 1 },
				exit: { opacity: 0, y: 3, scale: 0.97 },
			};
	const transition = reduce
		? { duration: 0 }
		: { type: "spring" as const, stiffness: 480, damping: 34, mass: 0.7 };

	return (
		<div className="flex flex-wrap items-center gap-1.5">
			<AnimatePresence initial={false}>
				{compaction && (
					<motion.span
						key="compaction"
						{...enter}
						transition={transition}
						className="inline-flex items-center gap-1.5 rounded-md border border-accent-500/30 bg-accent-500/10 px-2 py-1 text-[11px] text-accent-300"
					>
						<IconMinimize size={11} className="shrink-0 text-accent-400" />
						<span>Compacting context</span>
						{/* liveness dot — same pattern as ThinkingBlock; the global
						    reduced-motion CSS override freezes the pulse. */}
						<span className="h-1 w-1 animate-pulse rounded-full bg-accent-400" />
					</motion.span>
				)}
				{retry && (
					<motion.span
						key="retry"
						{...enter}
						transition={transition}
						className="inline-flex items-center gap-1.5 rounded-md border border-err-500/30 bg-err-500/10 px-2 py-1 text-[11px] text-err-300"
						title={`Last attempt failed: retrying (${retry.attempt}/${retry.maxAttempts})`}
					>
						<motion.span
							animate={reduce ? undefined : { rotate: 360 }}
							transition={
								reduce
									? undefined
									: { repeat: Infinity, ease: "linear", duration: 1 }
							}
							className="inline-flex shrink-0 items-center text-err-400"
						>
							<IconRefresh size={11} />
						</motion.span>
						<span>
							Retrying · attempt {retry.attempt}/{retry.maxAttempts}
						</span>
					</motion.span>
				)}
				{queued > 0 && (
					<motion.span
						key="queue"
						{...enter}
						transition={transition}
						className="inline-flex items-center gap-1.5 rounded-md border border-ink-700 bg-ink-850 px-2 py-1 text-[11px] text-ink-400"
					>
						<IconStack2 size={11} className="shrink-0 text-ink-500" />
						<span>{queued} queued</span>
					</motion.span>
				)}
			</AnimatePresence>
		</div>
	);
}

// activity's reference is stable across plain streaming tokens (the reducer
// only mints a new activity object when one of the 5 activity events fires),
// so this comparator skips re-render on every text delta during a normal turn.
function activityEqual(prev: Props, next: Props): boolean {
	return prev.activity === next.activity;
}

export const TurnActivityIndicatorMemo = memo(
	TurnActivityIndicator,
	activityEqual,
);
