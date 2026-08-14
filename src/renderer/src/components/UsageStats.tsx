import { memo, useEffect, useMemo, useRef, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { SPRINGS } from "../motionTokens";
import { IconCalendarStats, IconRefresh } from "@tabler/icons-react";
import type {
	UsageRange,
	UsageStats,
	UsageDayBucket,
	UsageProjectBucket,
	UsageModelBucket,
} from "../env";

interface Props {
	/** Compact mode: shows only the headline tiles + a thin heatmap strip (for Home). */
	compact?: boolean;
	/** Open the full Settings → usage view (Home's "see more" affordance). */
	onOpenFull?: () => void;
}

const RANGE_LABELS: Record<UsageRange, string> = {
	"7d": "Week",
	"30d": "Month",
	all: "All time",
};

/** Format tokens compactly: 1.2k / 3.4M. */
function fmtTokens(n: number): string {
	if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
	if (n >= 1000) return `${(n / 1000).toFixed(1)}k`;
	return String(n);
}

/** Format USD cost: $0.012 → "$0.01"; $0 → "—". */
function fmtCost(n: number): string {
	if (n <= 0) return "—";
	if (n < 0.01) return `<$0.01`;
	if (n < 1) return `$${n.toFixed(2)}`;
	return `$${n.toFixed(2)}`;
}

/** Resolve 4-level heatmap intensity (0=none,1=light,2=med,3=dark) from a
 *  day's message count. Thresholds tuned for typical daily activity. */
function intensity(
	day: UsageDayBucket | undefined,
	max: number,
): 0 | 1 | 2 | 3 {
	if (!day || day.messages === 0 || max === 0) return 0;
	const ratio = day.messages / max;
	if (ratio > 0.66) return 3;
	if (ratio > 0.33) return 2;
	return 1;
}

const INTENSITY_CLASS: Record<0 | 1 | 2 | 3, string> = {
	0: "bg-ink-800/60",
	1: "bg-accent-700/40",
	2: "bg-accent-500/60",
	3: "bg-accent-400/90",
};

/**
 * Usage dashboard — Claude Code /stats style. Aggregates every persisted
 * session's assistant messages into a daily heatmap, week/month rollups, top
 * projects, and a model breakdown.
 *
 * The range switcher scopes ONLY the four headline tiles (sessions / messages
 * / tokens / cost). The heatmap is a fixed 90-day strip (always all-time);
 * projects and models are always all-time too. A range switch re-fetches and
 * re-totals just the headline.
 *
 * No backdrop-blur (the panel repaints on range switch). Animations are
 * transform/opacity only, honoring prefers-reduced-motion.
 */
export function UsageStats({ compact, onOpenFull }: Props): React.JSX.Element {
	const reduce = useReducedMotion();
	const [range, setRange] = useState<UsageRange>("30d");
	const [stats, setStats] = useState<UsageStats | null>(null);
	const [loading, setLoading] = useState(false);

	const seqRef = useRef(0);
	const load = useMemo(
		() => async (r: UsageRange) => {
			// Request token: a fast range switch must not let an older response
			// overwrite the newer range's stats.
			const seq = ++seqRef.current;
			setLoading(true);
			try {
				const s = (await window.pi.getUsageStats(r)) as UsageStats | null;
				if (seq !== seqRef.current) return;
				setStats(s ?? null);
			} catch {
				if (seq !== seqRef.current) return;
				setStats(null);
			} finally {
				if (seq === seqRef.current) setLoading(false);
			}
		},
		[],
	);

	useEffect(() => {
		void load(range);
	}, [range, load]);

	if (!window.pi) {
		return (
			<div className="px-1 py-6 text-center text-[12px] text-ink-500">
				Usage tracking is unavailable in preview mode.
			</div>
		);
	}

	if (!stats && loading) {
		return (
			<div className="flex items-center gap-2 px-1 py-6 text-[12px] text-ink-500">
				<IconRefresh size={13} className="animate-spin" /> Aggregating sessions…
			</div>
		);
	}

	if (!stats || stats.totalMessages === 0) {
		return (
			<div className="px-1 py-6 text-center text-[12px] text-ink-500">
				No usage data yet. Send a message to start tracking.
			</div>
		);
	}

	return (
		<div className={compact ? "space-y-3" : "space-y-5"}>
			{/* Range switcher + refresh */}
			<div className="flex items-center justify-between">
				<div className="flex items-center gap-1 rounded-[8px] border border-ink-700/60 bg-ink-850/60 p-0.5">
					{(Object.keys(RANGE_LABELS) as UsageRange[]).map((r) => (
						<button
							key={r}
							onClick={() => setRange(r)}
							className={`relative rounded-[6px] px-2.5 py-1 text-[11px] transition-colors ${
								range === r ? "text-ink-100" : "text-ink-500 hover:text-ink-300"
							}`}
						>
							{range === r &&
								(reduce ? (
									<span className="absolute inset-0 rounded-[6px] bg-ink-700" />
								) : (
									<motion.span
										layoutId="usage-range-pill"
										className="absolute inset-0 rounded-[6px] bg-ink-700"
										transition={SPRINGS.marker}
									/>
								))}
							<span className="relative">{RANGE_LABELS[r]}</span>
						</button>
					))}
				</div>
				<button
					onClick={() => void load(range)}
					className="flex items-center gap-1 rounded-[6px] px-1.5 py-1 text-[11px] text-ink-500 transition-colors hover:bg-ink-800 hover:text-ink-300"
					title="Refresh"
				>
					<IconRefresh size={12} className={loading ? "animate-spin" : ""} />
				</button>
			</div>

			{/* Headline tiles */}
			<Tiles stats={stats} compact={compact} />

			{/* Heatmap */}
			<Heatmap days={stats.days} reduce={reduce} />

			{!compact && (
				<>
					{/* Top projects */}
					<ProjectList
						projects={stats.projects}
						totalTokens={stats.totalTokens}
					/>

					{/* Model breakdown */}
					<ModelList models={stats.models} />
				</>
			)}

			{compact && onOpenFull && (
				<button
					onClick={onOpenFull}
					className="flex w-full items-center justify-center gap-1.5 rounded-[8px] border border-ink-700/60 bg-ink-850/40 py-2 text-[11px] text-ink-400 transition-colors hover:bg-ink-800 hover:text-ink-200"
				>
					<IconCalendarStats size={12} /> View full statistics
				</button>
			)}
		</div>
	);
}

// ---------------------------------------------------------------------------
// Headline tiles
// ---------------------------------------------------------------------------

const Tiles = memo(function Tiles({
	stats,
	compact,
}: {
	stats: UsageStats;
	compact?: boolean;
}): React.JSX.Element {
	const reduce = useReducedMotion();
	const items = [
		{ label: "Sessions", value: String(stats.totalSessions) },
		{ label: "Messages", value: stats.totalMessages.toLocaleString() },
		{ label: "Tokens", value: fmtTokens(stats.totalTokens) },
		{ label: "Cost", value: fmtCost(stats.totalCost) },
	];
	return (
		<div
			className={`grid ${compact ? "grid-cols-4 gap-1.5" : "grid-cols-2 gap-2"}`}
		>
			{items.map((it) => (
				<motion.div
					key={it.label}
					initial={reduce ? false : { opacity: 0, y: 6 }}
					animate={{ opacity: 1, y: 0 }}
					transition={{ duration: 0.2 }}
					className="rounded-[8px] border border-ink-700/60 bg-ink-850/60 px-2.5 py-2"
				>
					<div className="text-[9px] uppercase tracking-[0.1em] text-ink-500">
						{it.label}
					</div>
					<div
						className={`mt-0.5 font-mono tabular-nums text-ink-100 ${
							compact ? "text-[13px]" : "text-[16px]"
						}`}
					>
						{it.value}
					</div>
				</motion.div>
			))}
		</div>
	);
});

// ---------------------------------------------------------------------------
// Heatmap — 7×12 grid (12 weekly columns × 7 weekday rows), today at bottom-right
// ---------------------------------------------------------------------------

const Heatmap = memo(function Heatmap({
	days,
	reduce,
}: {
	days: UsageDayBucket[];
	reduce: boolean | null;
}): React.JSX.Element | null {
	// `days` is a gap-filled 168-day window (oldest→newest). Reshape into 24
	// weekly columns of 7 days each (Mon..Sun).
	const { weeks, max } = useMemo(() => {
		let m = 0;
		for (const d of days) if (d.messages > m) m = d.messages;
		const cols: UsageDayBucket[][] = [];
		for (let i = 0; i < days.length; i += 7) cols.push(days.slice(i, i + 7));
		return { weeks: cols, max: m };
	}, [days]);

	if (weeks.length === 0) return null;

	return (
		<div className="rounded-[8px] border border-ink-700/60 bg-ink-850/40 p-2.5">
			<div className="mb-1.5 flex items-center justify-between">
				<span className="text-[9px] uppercase tracking-[0.1em] text-ink-500">
					Last 24 weeks
				</span>
				<Legend />
			</div>
			{/* 24 columns × 7 rows of small square cells, fills the card width */}
			<div className="flex gap-[2px]">
				{weeks.map((week, wi) => (
					<div key={wi} className="flex flex-1 flex-col gap-[2px]">
						{Array.from({ length: 7 }).map((_, di) => {
							const day = week[di];
							return (
								<Cell
									key={`${wi}-${di}`}
									lvl={intensity(day, max)}
									day={day}
									reduce={reduce}
								/>
							);
						})}
					</div>
				))}
			</div>
		</div>
	);
});

/** A single heatmap cell. Memoized: only re-renders if its intensity/day change. */
const Cell = memo(function Cell({
	lvl,
	day,
	reduce,
}: {
	lvl: 0 | 1 | 2 | 3;
	day: UsageDayBucket | undefined;
	reduce: boolean | null;
}): React.JSX.Element {
	const title = day
		? `${day.date}: ${day.messages} msg · ${fmtTokens(day.tokens)} tok · ${fmtCost(day.cost)}`
		: "";
	return (
		<motion.div
			initial={reduce ? false : { opacity: 0, scale: 0.6 }}
			animate={{ opacity: 1, scale: 1 }}
			transition={{ duration: 0.15 }}
			title={title}
			className={`aspect-square w-full rounded-[2px] ${INTENSITY_CLASS[lvl]}`}
		/>
	);
});

const Legend = memo(function Legend(): React.JSX.Element {
	return (
		<div className="flex items-center gap-1 text-[8px] text-ink-600">
			<span>less</span>
			{([0, 1, 2, 3] as const).map((l) => (
				<span
					key={l}
					className={`h-[9px] w-[9px] rounded-[2px] ${INTENSITY_CLASS[l]}`}
				/>
			))}
			<span>more</span>
		</div>
	);
});

// ---------------------------------------------------------------------------
// Top projects
// ---------------------------------------------------------------------------

const ProjectList = memo(function ProjectList({
	projects,
	totalTokens,
}: {
	projects: UsageProjectBucket[];
	totalTokens: number;
}): React.JSX.Element | null {
	const top = projects.slice(0, 6);
	if (top.length === 0) return null;
	return (
		<div className="rounded-[8px] border border-ink-700/60 bg-ink-850/40 p-2.5">
			<div className="mb-2 text-[9px] uppercase tracking-[0.1em] text-ink-500">
				Top projects
			</div>
			<div className="space-y-1.5">
				{top.map((p) => {
					const pct = totalTokens > 0 ? (p.tokens / totalTokens) * 100 : 0;
					return (
						<div key={p.cwd} className="flex items-center gap-2">
							<span
								className="w-28 shrink-0 truncate text-[11px] text-ink-300"
								title={p.cwd}
							>
								{p.label}
							</span>
							<div className="h-[6px] flex-1 overflow-hidden rounded-full bg-ink-800">
								<div
									className="h-full rounded-full bg-accent-500/70"
									style={{ width: `${Math.max(2, pct)}%` }}
								/>
							</div>
							<span className="w-14 shrink-0 text-right font-mono text-[10px] tabular-nums text-ink-500">
								{pct.toFixed(0)}%
							</span>
						</div>
					);
				})}
			</div>
		</div>
	);
});

// ---------------------------------------------------------------------------
// Model breakdown
// ---------------------------------------------------------------------------

const ModelList = memo(function ModelList({
	models,
}: {
	models: UsageModelBucket[];
}): React.JSX.Element | null {
	if (models.length === 0) return null;
	return (
		<div className="rounded-[8px] border border-ink-700/60 bg-ink-850/40 p-2.5">
			<div className="mb-2 text-[9px] uppercase tracking-[0.1em] text-ink-500">
				Models
			</div>
			<div className="space-y-1">
				<div className="grid grid-cols-[1fr_auto_auto_auto] gap-2 px-1 pb-1 text-[9px] uppercase tracking-wider text-ink-600">
					<span>Model</span>
					<span className="w-14 text-right">Msgs</span>
					<span className="w-16 text-right">Tokens</span>
					<span className="w-14 text-right">Cost</span>
				</div>
				{models.map((m) => (
					<div
						key={m.key}
						className="grid grid-cols-[1fr_auto_auto_auto] items-center gap-2 rounded-[6px] px-1 py-1 hover:bg-ink-800/50"
					>
						<span
							className="truncate font-mono text-[11px] text-ink-300"
							title={m.key}
						>
							{m.model}
							<span className="text-ink-600"> · {m.provider}</span>
						</span>
						<span className="w-14 text-right font-mono text-[10px] tabular-nums text-ink-400">
							{m.messages.toLocaleString()}
						</span>
						<span className="w-16 text-right font-mono text-[10px] tabular-nums text-ink-400">
							{fmtTokens(m.tokens)}
						</span>
						<span className="w-14 text-right font-mono text-[10px] tabular-nums text-accent-300">
							{fmtCost(m.cost)}
						</span>
					</div>
				))}
			</div>
		</div>
	);
});
