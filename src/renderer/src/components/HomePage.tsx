import { motion, useReducedMotion } from "motion/react";
import { EASE_OUT } from "../motionTokens";
import { InitializingIndicator } from "./InitializingIndicator";
import { EmptyHero } from "./EmptyHero";
import { UsageStats } from "./UsageStats";

interface Props {
	engineReady: boolean;
	/** Open the full Settings → usage view (Home's "see more" affordance). */
	onOpenUsage?: () => void;
	/** Bottom-docked composer (with the project selector), rendered by App. */
	children?: React.ReactNode;
}

/**
 * Home / empty state — brand hero only, with the composer docked at the
 * bottom (its project selector picks the working directory). Visual
 * language: editorial calm. One accent glow, tight display type, hairline
 * borders, quiet staggered entrance.
 */
export function HomePage({
	engineReady,
	onOpenUsage,
	children,
}: Props): React.JSX.Element {
	const reduceMotion = useReducedMotion();
	/** Reduced motion (or headless QA): render final state immediately. */
	const enter = (delay: number) =>
		reduceMotion
			? {}
			: {
					initial: { opacity: 0, y: 14 },
					animate: { opacity: 1, y: 0 },
					transition: {
						duration: 0.5,
						delay,
						ease: EASE_OUT,
					},
				};

	return (
		<div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
			{/* Ambient depth — fixed-feel layer, never intercepts input */}
			<div className="ambient-glow" aria-hidden />

			{/* pb for the docked composer; symmetric-ish padding keeps the hero
			    optically centered (justify-center handles the vertical rhythm,
			    so the top padding only matters when content overflows to scroll). */}
			<div className="relative flex min-h-0 flex-1 flex-col items-center justify-center overflow-y-auto px-6 pb-10 pt-10">
				{/* Hero: brand mark + tight display type */}
				<motion.div {...enter(0)}>
					<EmptyHero>
						{/* Home-only caption — the session empty state has none. */}
						<p className="mx-auto mt-2.5 max-w-[420px] text-[13px] leading-relaxed text-ink-500">
							Point pi at a project. It reads the code first, then fixes,
							builds, or explains on your word.
						</p>

						{/* Engine boot (first launch / new project session) — show progress */}
						{!engineReady && (
							<div className="mt-4 flex justify-center">
								<InitializingIndicator />
							</div>
						)}
					</EmptyHero>
				</motion.div>

				{/* Compact usage summary — full dashboard lives in Settings → usage. */}
				{engineReady && (
					<motion.div className="mt-6 w-full max-w-[560px]" {...enter(0.15)}>
						<UsageStats compact onOpenFull={onOpenUsage} />
					</motion.div>
				)}
			</div>

			{/* Composer with the project (working directory) selector */}
			{children}
		</div>
	);
}
