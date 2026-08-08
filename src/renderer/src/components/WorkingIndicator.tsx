import { useEffect, useState } from "react";
import { useReducedMotion } from "motion/react";

export type WorkingStyleId = "pixel" | "dots" | "spinner" | "phrases";

export const WORKING_STYLES: {
	id: WorkingStyleId;
	label: string;
	desc: string;
}[] = [
	{
		id: "pixel",
		label: "Pixel π+",
		desc: "Pixel π with a blinking + and left-to-right rainbow wave",
	},
	{
		id: "dots",
		label: "Dots",
		desc: "“working…” with three bouncing dots",
	},
	{
		id: "spinner",
		label: "Spinner",
		desc: "Rotating braille glyph",
	},
	{
		id: "phrases",
		label: "Phrases",
		desc: "Cycling status words (Claude Code style)",
	},
];

export const DEFAULT_WORKING_STYLE: WorkingStyleId = "pixel";

const KEY = "pi-plus:working-style";

export function loadWorkingStyle(): WorkingStyleId {
	try {
		const s = localStorage.getItem(KEY);
		if (s && WORKING_STYLES.some((w) => w.id === s)) return s as WorkingStyleId;
	} catch {
		/* ignore */
	}
	return DEFAULT_WORKING_STYLE;
}

export function saveWorkingStyle(id: WorkingStyleId): void {
	try {
		localStorage.setItem(KEY, id);
	} catch {
		/* ignore */
	}
}

/** Pixel-art glyphs: '█' = lit pixel, ' ' = empty. */
const PI_GRID = ["██████", "██  ██", "██  ██", "██  ██", "██  ██"];
const PLUS_GRID = [" █ ", "███", " █ "];

const SPINNER = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"];
const PHRASES = ["Thinking", "Working", "Reasoning", "Researching", "Writing"];

/** Rotate through a frame set on an interval (frozen under reduced motion). */
function useFrame(len: number, ms: number, active = true): number {
	const reduce = useReducedMotion();
	const [i, setI] = useState(0);
	useEffect(() => {
		if (reduce || !active) return;
		const t = setInterval(() => setI((v) => (v + 1) % len), ms);
		return () => clearInterval(t);
	}, [len, ms, active, reduce]);
	return i;
}

/** A pixel grid filled with a left-to-right rainbow wave. Hue depends on the
 * column x (rainbow across the glyph) plus an animated `--wave` phase that
 * advances over time, so the rainbow slides left→right like keyboard wave
 * lighting. `hsl()` wraps hue >360, giving a seamless looping sweep. */
function PixelGlyph({ grid }: { grid: string[] }): React.JSX.Element {
	const px = 2; // ~body-text size for the whole glyph
	return (
		<div className="flex flex-col" style={{ gap: 1 }}>
			{grid.map((row, y) => (
				<div key={y} className="flex" style={{ gap: 1 }}>
					{row.split("").map((c, x) => (
						<span
							key={x}
							className="inline-block"
							style={{
								width: px,
								height: px,
								background:
									c === "█"
										? `hsl(calc(var(--wave) + ${x * 50} + ${y * 12}) 90% 58%)`
										: "transparent",
							}}
						/>
					))}
				</div>
			))}
		</div>
	);
}

/** Pixel π with a blinking + beside it, static (no drift). */
function PixelPi(): React.JSX.Element {
	return (
		<div className="pi-pixel flex items-end gap-1">
			<PixelGlyph grid={PI_GRID} />
			<div className="pi-plus-blink">
				<PixelGlyph grid={PLUS_GRID} />
			</div>
		</div>
	);
}

function Dots(): React.JSX.Element {
	return (
		<div className="flex items-center gap-1.5 text-[12px] text-ink-500">
			<span>working</span>
			<span className="flex gap-0.5">
				{[0, 1, 2].map((i) => (
					<span
						key={i}
						className="pi-dot h-1 w-1 rounded-full bg-accent-400"
						style={{ animationDelay: `${i * 0.18}s` }}
					/>
				))}
			</span>
		</div>
	);
}

function Spinner(): React.JSX.Element {
	const i = useFrame(SPINNER.length, 90);
	return (
		<div className="flex items-center gap-1.5 font-mono text-[12px] text-accent-400">
			<span>{SPINNER[i]}</span>
			<span className="text-ink-500">working…</span>
		</div>
	);
}

function Phrases(): React.JSX.Element {
	const i = useFrame(PHRASES.length, 900);
	return (
		<div className="flex items-center gap-1.5 text-[12px] text-ink-500">
			<span>{PHRASES[i]}</span>
			<span className="flex gap-0.5">
				{[0, 1, 2].map((d) => (
					<span
						key={d}
						className="pi-dot h-1 w-1 rounded-full bg-accent-400"
						style={{ animationDelay: `${d * 0.18}s` }}
					/>
				))}
			</span>
		</div>
	);
}

/** Animated status shown while the pi agent is working. */
export function WorkingIndicator({
	style,
}: {
	style: WorkingStyleId;
}): React.JSX.Element {
	switch (style) {
		case "dots":
			return <Dots />;
		case "spinner":
			return <Spinner />;
		case "phrases":
			return <Phrases />;
		default:
			return <PixelPi />;
	}
}
