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
// model breakdown are always all-time — one scan computes all three ranges'
// totals at once, so a range switch never re-scans: it just re-picks the
// cached slice.
//
// Runs asynchronously (no sync fs on the main process — a large history must
// never freeze the UI) and the full scan is cached behind a cheap tree
// fingerprint (dir mtimes + each file's name/size/mtime — no content reads),
// so repeated opens / range switches are instant and the cache self-invalidates
// the moment any session file changes.

import { join } from "node:path";
import { existsSync } from "node:fs";
import { readdir, readFile, stat } from "node:fs/promises";
import type { Dirent } from "node:fs";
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

interface ScanResult {
	/** Headline totals for every range, computed in the same single pass. */
	perRange: Record<UsageRange, Acc>;
	totalSessionsAllTime: number;
	days: DayBucket[];
	projects: ProjectBucket[];
	models: ModelBucket[];
}

/** Cached scan, invalidated by a cheap tree fingerprint (no content reads). */
interface CacheEntry {
	signature: string;
	result: ScanResult;
}

let cache: CacheEntry | null = null;

/** Fingerprint of the sessions tree: project-dir mtimes + every session
 *  file's (name, size, mtime). Appends / renames / deletes all change it. */
async function dataSignature(root: string): Promise<string> {
	const parts: string[] = [];
	let dirs: Dirent[];
	try {
		dirs = await readdir(root, { withFileTypes: true });
	} catch {
		return "";
	}
	for (const d of dirs) {
		if (!d.isDirectory()) continue;
		const dir = join(root, d.name);
		try {
			const st = await stat(dir);
			parts.push(`d:${d.name}:${st.mtimeMs}`);
		} catch {
			continue;
		}
		let files: Dirent[];
		try {
			files = await readdir(dir, { withFileTypes: true });
		} catch {
			continue;
		}
		for (const f of files) {
			if (!f.isFile() || !f.name.endsWith(".jsonl")) continue;
			try {
				const st = await stat(join(dir, f.name));
				parts.push(`f:${f.name}:${st.size}:${st.mtimeMs}`);
			} catch {
				/* vanished mid-walk */
			}
		}
	}
	return parts.join("|");
}

/**
 * Scan every session file under the sessions root and aggregate usage.
 *
 * One pass produces:
 *   - all-time per-project / per-model breakdown (always full history)
 *   - a fixed 90-day day-bucket series for the heatmap (always full history)
 *   - headline totals for ALL ranges at once (7d / 30d / all)
 *
 * Bounded I/O: files are read once, line by line, parsing only the fields
 * needed. Async throughout — the event loop keeps serving the UI even when a
 * huge history takes a while; the caller caches the result.
 */
async function scanUsage(root: string): Promise<ScanResult | null> {
	if (!existsSync(root)) return null;
	const now = Date.now();
	const rangeFrom: Record<UsageRange, number> = {
		"7d": now - 7 * DAY_MS,
		"30d": now - 30 * DAY_MS,
		all: 0,
	};
	const perRange: Record<UsageRange, Acc> = {
		"7d": emptyAcc(),
		"30d": emptyAcc(),
		all: emptyAcc(),
	};
	const days = new Map<string, DayBucket>();
	const projects = new Map<string, ProjectBucket>();
	const models = new Map<string, ModelBucket>();
	const heatmapFromTs = now - (HEATMAP_DAYS - 1) * DAY_MS;
	let totalSessionsAllTime = 0;

	const ensureDay = (date: string): DayBucket => {
		let b = days.get(date);
		if (!b) {
			b = { date, messages: 0, tokens: 0, cost: 0 };
			days.set(date, b);
		}
		return b;
	};

	let projectDirs: Dirent[];
	try {
		projectDirs = await readdir(root, { withFileTypes: true });
	} catch {
		return null;
	}

	for (const entry of projectDirs) {
		if (!entry.isDirectory()) continue;
		const dir = join(root, entry.name);
		let files: Dirent[];
		try {
			files = await readdir(dir, { withFileTypes: true });
		} catch {
			continue;
		}
		for (const f of files) {
			if (!f.isFile() || !f.name.endsWith(".jsonl")) continue;
			const filePath = join(dir, f.name);
			let content: string;
			try {
				content = await readFile(filePath, "utf8");
			} catch {
				continue;
			}
			totalSessionsAllTime++;
			// Ranged session count: count a file once if it was active in range
			// (mtime >= the range's start). "all" always counts it.
			let fileMtime = 0;
			try {
				fileMtime = (await stat(filePath)).mtimeMs;
			} catch {
				/* keep 0 */
			}
			if (fileMtime >= rangeFrom["7d"]) perRange["7d"].sessions++;
			if (fileMtime >= rangeFrom["30d"]) perRange["30d"].sessions++;
			perRange.all.sessions++;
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

				// Ranged headline totals: "all" counts every timestamped message;
				// 7d/30d add the window check (timeless entries never count).
				if (ts) {
					perRange.all.messages++;
					perRange.all.tokens += tokens;
					perRange.all.cost += cost;
					if (ts >= rangeFrom["7d"]) {
						perRange["7d"].messages++;
						perRange["7d"].tokens += tokens;
						perRange["7d"].cost += cost;
					}
					if (ts >= rangeFrom["30d"]) {
						perRange["30d"].messages++;
						perRange["30d"].tokens += tokens;
						perRange["30d"].cost += cost;
					}
				}
			}
			// Count sessions per project (one file = one session), all-time.
			if (cwdForFile) {
				const pb = projects.get(cwdForFile);
				if (pb) pb.sessions++;
			}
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

	return {
		perRange,
		totalSessionsAllTime,
		days: dayList,
		projects: projectList,
		models: modelList,
	};
}

/** Slice a cached full scan to one range's headline totals. */
function pickUsage(result: ScanResult, range: UsageRange): UsageStats {
	const t = result.perRange[range];
	return {
		range,
		totalSessions:
			range === "all" ? result.totalSessionsAllTime : t.sessions,
		totalMessages: t.messages,
		totalTokens: t.tokens,
		totalCost: t.cost,
		days: result.days,
		projects: result.projects,
		models: result.models,
	};
}

/** Fetch usage stats for a range. Async scan + signature cache: the first
 *  request after any data change pays the full scan; everything else — range
 *  switches, panel reopens — is an instant cache hit. */
export async function computeUsageStats(range: UsageRange): Promise<UsageStats> {
	const root = getSessionsRoot();
	if (!existsSync(root)) return emptyStats(range);
	const sig = await dataSignature(root);
	if (cache && cache.signature === sig) return pickUsage(cache.result, range);
	const result = await scanUsage(root);
	if (!result) return emptyStats(range);
	cache = { signature: sig, result };
	return pickUsage(result, range);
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
