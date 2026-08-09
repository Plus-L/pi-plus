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
		desc: "Pixel π+ with a multicolour meteor shower streaking across it",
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

/** Pixel-art π+ on an 11×6 canvas. The π has a top bar with legs that
 * splay outward toward the baseline and a kicked-out left foot, so it reads
 * as π rather than 冂; the + sits as a top-right superscript. */
const PI_PLUS_GRID = [
	"#######.#..",
	".##.##.###.",
	".##.##..#..",
	".##.##.....",
	".##..##....",
	"##...##....",
];

const GRID_H = 6;
/** One meteor spawns every N ticks (~0.44s at 55ms/tick) — dense enough
 * that ~2 streaks are on the glyph at any moment. The per-tick scan stays
 * bounded (a handful of meteors × trail cells × 32 lit cells), so density
 * costs microseconds, not frames. */
const METEOR_PERIOD = 8;
/** Head travel in cells per tick along the fall axis. */
const METEOR_SPEED = 0.55;
/** Trail length in cells behind the head. */
const METEOR_LEN = 7;
/** Pseudo-random head start columns (cycles deterministically). */
const METEOR_STARTS = [9, 4, 10, 2, 7, 0, 5, 8, 3, 6];
/** Per-meteor hues (emerald / sky / violet / amber / magenta…). Cycled by
 * meteor index on a different period than the start columns, so colour ×
 * position combos keep rotating. The dim base fill stays on the theme
 * accent — the streaks are the only multi-hue moment, like a real shower. */
const METEOR_HUES = [160, 205, 265, 42, 330, 185, 290, 18];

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

/** The brightest meteor contribution to cell (x, y) at `tick`: its glow
 * (0..1, sqrt falloff so the mid-tail stays readable at tiny size) and the
 * hue of the meteor producing it. Meteors fall down-left; trails extend
 * up-right. Only the last few meteors can overlap the grid — bounded scan. */
function meteorAt(x: number, y: number, tick: number): { glow: number; hue: number } {
	let glow = 0;
	let hue = 0;
	// The latest meteor still able to touch the grid started at most
	// (GRID_H + trail) / speed ticks ago — skip everything older.
	const oldest =
		Math.floor(
			(tick - (GRID_H + METEOR_LEN * 1.5) / METEOR_SPEED) / METEOR_PERIOD,
		) - 1;
	for (let m = Math.max(0, oldest); m * METEOR_PERIOD <= tick; m++) {
		const prog = (tick - m * METEOR_PERIOD) * METEOR_SPEED;
		const hx = METEOR_STARTS[m % METEOR_STARTS.length] - prog * 0.5;
		const hy = -1 + prog;
		for (let k = 0; k <= METEOR_LEN; k++) {
			if (Math.round(hx + k * 0.5) === x && Math.round(hy - k) === y) {
				const g = Math.sqrt(1 - k / (METEOR_LEN + 1));
				if (g > glow) {
					glow = g;
					hue = METEOR_HUES[m % METEOR_HUES.length];
				}
				break;
			}
		}
	}
	return { glow, hue };
}

/** Pixel π+ with meteor showers: the glyph stays dimly lit in the accent
 * color while bright meteor heads with fading trails sweep down-left across
 * it. Static (dimmer, even fill) under reduced motion. Re-renders only this
 * ~30-cell subtree per tick — the app shell never sees the animation. */
function PixelPiMeteors(): React.JSX.Element {
	const reduce = useReducedMotion();
	const [tick, setTick] = useState(0);
	useEffect(() => {
		if (reduce) return;
		const t = setInterval(() => setTick((v) => v + 1), 55);
		return () => clearInterval(t);
	}, [reduce]);

	const px = 2;
	return (
		<div
			className="flex flex-col"
			style={{ gap: 1 }}
			title="π+ working"
			aria-label="working"
		>
			{PI_PLUS_GRID.map((row, y) => (
				<div key={y} className="flex" style={{ gap: 1 }}>
					{row.split("").map((c, x) => {
						if (c !== "#") {
							return (
								<span
									key={x}
									className="inline-block"
									style={{ width: px, height: px }}
								/>
							);
						}
						const { glow, hue } = reduce
							? { glow: 0, hue: 0 }
							: meteorAt(x, y, tick);
						// Base fill: theme accent, dim (26%). A passing meteor
						// repaints the cell in its own hue — bright head, tail
						// fading along the same hue (alpha tracks the glow).
						const background =
							glow > 0
								? `hsl(${hue} 92% ${52 + glow * 20}% / ${0.25 + glow * 0.75})`
								: `color-mix(in srgb, var(--accent-300) ${reduce ? 45 : 26}%, transparent)`;
						return (
							<span
								key={x}
								className="inline-block rounded-[0.5px]"
								style={{
									width: px,
									height: px,
									background,
									boxShadow:
										glow > 0.75
											? `0 0 4px hsl(${hue} 92% 68%)`
											: undefined,
								}}
							/>
						);
					})}
				</div>
			))}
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
			return <PixelPiMeteors />;
	}
}
