import { motion, useReducedMotion } from "motion/react";
import { InitializingIndicator } from "./InitializingIndicator";

interface Props {
	engineReady: boolean;
	/** Bottom-docked composer (with the project selector), rendered by App. */
	children?: React.ReactNode;
}

/**
 * Home / empty state — brand hero only, with the composer docked at the
 * bottom (its project selector picks the working directory). Visual
 * language: editorial calm. One accent glow, tight display type, hairline
 * borders, quiet staggered entrance.
 */
export function HomePage({ engineReady, children }: Props): React.JSX.Element {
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
						ease: [0.16, 1, 0.3, 1] as const,
					},
				};

	return (
		<div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
			{/* Ambient depth — fixed-feel layer, never intercepts input */}
			<div className="ambient-glow" aria-hidden />

			<div className="relative flex min-h-0 flex-1 flex-col items-center justify-center overflow-y-auto px-6 py-10">
				{/* Hero: brand mark + tight display type */}
				<motion.div className="text-center" {...enter(0)}>
					<div className="mx-auto mb-5 flex h-12 w-12 items-center justify-center rounded-xl border border-ink-700 bg-ink-850/80 text-[22px] font-medium text-ink-100 shadow-[0_1px_0_rgba(255,255,255,0.05)_inset]">
						π
					</div>
					<h1 className="text-[38px] font-semibold leading-[1.15] tracking-[-0.03em] text-ink-100">
						{/* Art-word mix: mono "Let's" (typewriter feel) + bold gradient "pi!" */}
						<span className="font-mono font-medium text-ink-300">
							Let&rsquo;s
						</span>{" "}
						{/* Art-word: brand accent gradient on "pi!". No italic: the slant pushes
						    glyphs past the bg-clip-text background box and clips them. */}
						<span className="inline-block bg-gradient-to-r from-accent-300 via-accent-400 to-accent-500 bg-clip-text font-bold text-transparent">
							pi!
						</span>
					</h1>
					<p className="mx-auto mt-2.5 max-w-[420px] text-[13px] leading-relaxed text-ink-500">
						Point pi at a project. It reads the code first, then fixes, builds,
						or explains on your word.
					</p>

					{/* Engine boot (first launch / new project session) — show progress */}
					{!engineReady && (
						<div className="mt-4 flex justify-center">
							<InitializingIndicator />
						</div>
					)}
				</motion.div>
			</div>

			{/* Composer with the project (working directory) selector */}
			{children}
		</div>
	);
}
