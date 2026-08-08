/**
 * "pi Initializing…" — "pi" set as accent-gradient art text, "Initializing"
 * in ink, with three bouncing accent dots (CSS `pi-dot`, frozen by the
 * existing reduced-motion media query). Shown while a session/engine boots
 * (first launch, new session, switching sessions) so a slow start reads as
 * progress instead of a dead screen.
 */
export function InitializingIndicator(): React.JSX.Element {
	return (
		<div className="flex items-center gap-2.5">
			<span className="text-[16px]">
				{/* Art-word: brand accent gradient on "pi". No italic: the slant pushes
				    glyphs past the bg-clip-text background box and clips them. */}
				<span className="inline-block bg-gradient-to-r from-accent-300 via-accent-400 to-accent-500 bg-clip-text font-bold text-transparent">
					pi
				</span>{" "}
				{/* Art-word mix: hairline wide-tracked "Initializing" */}
				<span className="font-light tracking-[0.16em] text-ink-400">
					Initializing
				</span>
			</span>
			<span className="flex gap-1">
				{[0, 1, 2].map((d) => (
					<span
						key={d}
						className="pi-dot h-2.5 w-2.5 rounded-full bg-accent-400"
						style={{ animationDelay: `${d * 0.18}s` }}
					/>
				))}
			</span>
		</div>
	);
}
