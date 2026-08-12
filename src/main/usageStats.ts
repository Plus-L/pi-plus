// Usage statistics aggregation over all persisted session JSONL files.
//
// The data source is ~/.pi/agent/sessions/--<cwd>--/<id>.jsonl. Every
// assistant message entry carries { provider, model, usage, timestamp } and
// the session header carries { cwd }. That is enough to build a Claude Code
// /stats-style dashboard (daily heatmap, week/month rollups, top projects,
// model breakdown) with no extra storage.
//
// The `range` argument scopes ONLY the four headline totals (sessions /
// messages / tokens / cost). The heatmap (last 90 days), project list, and
// model breakdown are always all-time — one scan computes both, so a range
// switch never re-scans different data, it just re-totals the headline.
//
// This is a pure file-scan: read-only, synchronous, bounded by the number of
// session files. Runs in the main process; the renderer gets a single
// aggregated payload over IPC.

import { join } from "node:path";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { getSessionsRoot } from "./sessionStore";

export type UsageRange = "7d" | "30d" | "all";

/** Number of days the heatmap spans (fixed, independent of `range`).
 *  7 rows × 24 columns = 168 days (~24 weeks). */
const HEATMAP_DAYS = 168;

/** One calendar day's aggregated activity (heatmap + week/month rollups). */
export interface DayBucket {
	/** YYYY-MM-DD (local). */
	date: string;
	messages: number;
	tokens: number;
	cost: number;
}

export interface ProjectBucket {
	cwd: string;
	/** Short label for display: last path segment (Windows \ and Unix / aware). */
	label: string;
	sessions: number;
	messages: number;
	tokens: number;
	cost: number;
}

export interface ModelBucket {
	/** "provider/model" composite key. */
	key: string;
	provider: string;
	model: string;
	messages: number;
	tokens: number;
	cost: number;
}

export interface UsageStats {
	range: UsageRange;
	/** Headline totals — scoped to `range`. */
	totalSessions: number;
	totalMessages: number;
	totalTokens: number;
	totalCost: number;
	/** Fixed 90-day window (oldest→newest, gap-filled), always all-time. */
	days: DayBucket[];
	/** Top projects by message count (desc), all-time. */
	projects: ProjectBucket[];
	/** Models by message count (desc), all-time. */
	models: ModelBucket[];
}

const DAY_MS = 86_400_000;

/** Local YYYY-MM-DD from a unix-ms timestamp. */
function localDay(ts: number): string {
	const d = new Date(ts);
	const y = d.getFullYear();
	const m = String(d.getMonth() + 1).padStart(2, "0");
	const day = String(d.getDate()).padStart(2, "0");
	return `${y}-${m}-${day}`;
}

/** Last path segment as a display label (Windows \ and Unix / aware). */
function baseLabel(dir: string): string {
	const seg = dir.split(/[\\/]/).filter(Boolean).pop();
	return seg || dir || "~";
}

interface RawUsage {
	input?: number;
	output?: number;
	cacheRead?: number;
	cacheWrite?: number;
	reasoning?: number;
	totalTokens?: number;
	cost?: { total?: number };
}

interface Acc {
	messages: number;
	tokens: number;
	cost: number;
	sessions: number;
}

function emptyAcc(): Acc {
	return { messages: 0, tokens: 0, cost: 0, sessions: 0 };
}

/**
 * Scan every session file under the sessions root and aggregate usage.
 *
 * One pass produces:
 *   - all-time per-project / per-model breakdown (always full history)
 *   - a fixed 90-day day-bucket series for the heatmap (always full history)
 *   - headline totals scoped to `range` (7d / 30d / all)
 *
 * Bounded I/O: files are read once, line by line, parsing only the fields
 * needed. A large history (hundreds of sessions) still completes in well
 * under a second.
 */
export function computeUsageStats(range: UsageRange): UsageStats {
	const root = getSessionsRoot();
	const now = Date.now();
	const rangeFromTs =
		range === "all" ? 0 : range === "7d" ? now - 7 * DAY_MS : now - 30 * DAY_MS;
	const heatmapFromTs = now - (HEATMAP_DAYS - 1) * DAY_MS;

	// All-time breakdown (projects / models / heatmap).
	const days = new Map<string, DayBucket>();
	const projects = new Map<string, ProjectBucket>();
	const models = new Map<string, ModelBucket>();
	// Headline totals scoped to `range`.
	const ranged = emptyAcc();
	let totalSessionsAllTime = 0;

	if (!existsSync(root)) return emptyStats(range);

	const ensureDay = (date: string): DayBucket => {
		let b = days.get(date);
		if (!b) {
			b = { date, messages: 0, tokens: 0, cost: 0 };
			days.set(date, b);
		}
		return b;
	};

	let projectDirs: string[];
	try {
		projectDirs = readdirSync(root, { withFileTypes: true })
			.filter((d) => d.isDirectory())
			.map((d) => join(root, d.name));
	} catch {
		return emptyStats(range);
	}

	for (const dir of projectDirs) {
		let files: string[];
		try {
			files = readdirSync(dir).filter((f) => f.endsWith(".jsonl"));
		} catch {
			continue;
		}
		for (const file of files) {
			const filePath = join(dir, file);
			let content: string;
			try {
				content = readFileSync(filePath, "utf8");
			} catch {
				continue;
			}
			totalSessionsAllTime++;
			// A session counts toward the ranged headline if its mtime is in range.
			let fileMtime = 0;
			try {
				fileMtime = (statSync(filePath) ?? { mtimeMs: 0 }).mtimeMs;
			} catch {
				/* keep 0 */
			}
			let cwdForFile = "";
			for (const line of content.split("\n")) {
				if (!line) continue;
				let entry: {
					type?: string;
					cwd?: string;
					message?: {
						role?: string;
						provider?: string;
						model?: string;
						usage?: RawUsage;
						timestamp?: number;
					};
				};
				try {
					entry = JSON.parse(line);
				} catch {
					continue;
				}
				if (entry.type === "session" && entry.cwd) {
					cwdForFile = entry.cwd;
					continue;
				}
				if (entry.type !== "message") continue;
				const m = entry.message;
				if (!m || m.role !== "assistant" || !m.usage) continue;

				const u = m.usage;
				const tokens =
					u.totalTokens ??
					(u.input ?? 0) +
						(u.output ?? 0) +
						(u.cacheRead ?? 0) +
						(u.cacheWrite ?? 0) +
						(u.reasoning ?? 0);
				const cost = u.cost?.total ?? 0;
				const ts = m.timestamp ?? 0;
				const provider = m.provider ?? "unknown";
				const model = m.model ?? "unknown";

				// All-time per-project / per-model breakdown.
				if (cwdForFile) {
					let pb = projects.get(cwdForFile);
					if (!pb) {
						pb = {
							cwd: cwdForFile,
							label: baseLabel(cwdForFile),
							sessions: 0,
							messages: 0,
							tokens: 0,
							cost: 0,
						};
						projects.set(cwdForFile, pb);
					}
					pb.messages++;
					pb.tokens += tokens;
					pb.cost += cost;
				}

				const mkey = `${provider}/${model}`;
				let mb = models.get(mkey);
				if (!mb) {
					mb = { key: mkey, provider, model, messages: 0, tokens: 0, cost: 0 };
					models.set(mkey, mb);
				}
				mb.messages++;
				mb.tokens += tokens;
				mb.cost += cost;

				// Fixed 90-day heatmap series (all-time, windowed to the last 90d).
				if (ts && ts >= heatmapFromTs) {
					const date = localDay(ts);
					const day = ensureDay(date);
					day.messages++;
					day.tokens += tokens;
					day.cost += cost;
				}

				// Ranged headline totals (7d / 30d / all).
				if (ts && ts >= rangeFromTs) {
					ranged.messages++;
					ranged.tokens += tokens;
					ranged.cost += cost;
				}
			}
			// Count sessions per project (one file = one session), all-time.
			if (cwdForFile) {
				const pb = projects.get(cwdForFile);
				if (pb) pb.sessions++;
			}
			// Ranged session count: count a file once if it was active in range.
			if (fileMtime >= rangeFromTs) ranged.sessions++;
		}
	}

	// Fixed 90-day window, oldest→newest, gap-filled.
	const dayList = fillDayGaps(days, heatmapFromTs, HEATMAP_DAYS);

	// ponytail: O(n log n) sorts on already-small arrays (tens of projects/models).
	const projectList = [...projects.values()].sort(
		(a, b) => b.messages - a.messages || b.cost - a.cost,
	);
	const modelList = [...models.values()].sort(
		(a, b) => b.messages - a.messages || b.cost - a.cost,
	);

	const totalSessions =
		range === "all" ? totalSessionsAllTime : ranged.sessions;

	return {
		range,
		totalSessions,
		totalMessages: ranged.messages,
		totalTokens: ranged.tokens,
		totalCost: ranged.cost,
		days: dayList,
		projects: projectList,
		models: modelList,
	};
}

/** Build a continuous `count`-day window ending today (oldest→newest),
 *  zero-filling gaps so the heatmap never has holes. */
function fillDayGaps(
	days: Map<string, DayBucket>,
	fromTs: number,
	count: number,
): DayBucket[] {
	const out: DayBucket[] = [];
	for (let i = 0; i < count; i++) {
		const date = localDay(fromTs + i * DAY_MS);
		out.push(days.get(date) ?? { date, messages: 0, tokens: 0, cost: 0 });
	}
	return out;
}

function emptyStats(range: UsageRange): UsageStats {
	return {
		range,
		totalSessions: 0,
		totalMessages: 0,
		totalTokens: 0,
		totalCost: 0,
		days: [],
		projects: [],
		models: [],
	};
}
