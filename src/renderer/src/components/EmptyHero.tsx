import { motion, useReducedMotion } from "motion/react";
import { EASE_OUT } from "../motionTokens";

/**
 * Shared brand hero for the two empty states: the home page (no session) and
 * a freshly-initialized session with no messages yet. Both render the same
 * icon + "Let's pi!" title — only the scale and layout differ.
 *
 * Differences are parameterized rather than forked:
 * - `compact` → horizontal layout, 28px title (session-view empty state)
 * - default   → vertical centered layout, 38px title (home page)
 *
 * Caller owns entrance motion + the stats block (those have different
 * gating/timing per host), passed via children.
 */
interface Props {
	/** Horizontal compact layout (session view). Default = home (vertical). */
	compact?: boolean;
	/** Extra content rendered below/after the title (stats, boot indicator, caption). */
	children?: React.ReactNode;
}

/** "Let's pi!" — the brand wordmark. The "pi!" gradient blooms in with a
 *  layered scale-in (slightly delayed vs the surrounding enter motion) so it
 *  reads as the focal point of the hero. Mount-only; static under reduced
 *  motion. A wider accent tonal range (200→600) gives a richer single-hue
 *  gradient without introducing a second colour. */
function PiWord(): React.JSX.Element {
	const reduce = useReducedMotion();
	return (
		<>
			<span className="font-mono font-medium text-ink-300">Let&rsquo;s</span>{" "}
			{/* No italic: the slant pushes glyphs past the bg-clip-text background
			    box and clips them. Scale (used in the entrance) does not. */}
			<motion.span
				initial={reduce ? false : { opacity: 0, scale: 0.92 }}
				animate={{ opacity: 1, scale: 1 }}
				transition={
					reduce
						? { duration: 0 }
						: { duration: 0.5, delay: 0.12, ease: EASE_OUT }
				}
				className="inline-block bg-gradient-to-r from-accent-200 via-accent-400 to-accent-600 bg-clip-text font-bold text-transparent"
			>
				pi!
			</motion.span>
		</>
	);
}

export function EmptyHero({ compact, children }: Props): React.JSX.Element {
	if (compact) {
		return (
			<div className="flex flex-col items-center">
				<div className="flex items-center gap-3">
					<img
						src="/icon.svg"
						alt=""
						aria-hidden
						className="h-10 w-10 select-none"
					/>
					<h1 className="text-[28px] font-semibold leading-[1.15] tracking-[-0.03em] text-ink-100">
						<PiWord />
					</h1>
				</div>
				{children}
			</div>
		);
	}

	return (
		<div className="text-center">
			<img
				src="/icon.svg"
				alt=""
				aria-hidden
				className="mx-auto mb-5 h-12 w-12 select-none"
			/>
			<h1 className="text-[38px] font-semibold leading-[1.15] tracking-[-0.03em] text-ink-100">
				<PiWord />
			</h1>
			{children}
		</div>
	);
}
