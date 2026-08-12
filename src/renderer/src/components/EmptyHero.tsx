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

const PI_WORD = (
	<>
		<span className="font-mono font-medium text-ink-300">Let&rsquo;s</span>{" "}
		{/* Brand accent gradient on "pi!". No italic: the slant pushes glyphs past
		    the bg-clip-text background box and clips them. */}
		<span className="inline-block bg-gradient-to-r from-accent-300 via-accent-400 to-accent-500 bg-clip-text font-bold text-transparent">
			pi!
		</span>
	</>
);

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
						{PI_WORD}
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
				{PI_WORD}
			</h1>
			{children}
		</div>
	);
}
