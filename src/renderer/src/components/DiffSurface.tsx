import {
	useCallback,
	useEffect,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import {
	IconCopy,
	IconCheck,
	IconFileDiff,
	IconArrowLeft,
	IconRefresh,
	IconList,
	IconColumns2,
} from "@tabler/icons-react";
import { parseDiff, type DiffRow, type Seg } from "../diffParse";
import { FileIcon } from "./fileIcons";
import { t } from "../i18n";

/**
 * Diff surface — hermes-style: a two-mode view.
 *
 *  1. Overview (no file selected): lists all git-changed files (status badges +
 *     file icons), fetched via `git status --porcelain`. Click one to view it.
 *  2. File diff (one file selected): real `git diff` vs HEAD, rendered line-level
 *     (+/- tint, dimmed context, muted hunks/headers, old/new gutters).
 *
 * When the tab carries an explicit `path` (opened from the transcript's
 * ChangedFilesCard), it skips the overview and shows that file directly.
 *
 * The parser lives in `diffParse.ts` (pure, node-runnable) — test_diff.ts
 * exercises it. Parsing is memoized on the raw diff.
 */

// Sign column + per-kind styling. Bg opacity kept low so the row reads as a
// tint, not a fill; emphasized word segments get a stronger inner highlight.
const SIGN: Record<string, string> = {
	add: "+",
	del: "−",
	ctx: "",
};
const SIGN_CLS: Record<string, string> = {
	add: "text-accent-500/60",
	del: "text-err-500/60",
	ctx: "text-ink-800",
};
const ROW_BG: Record<string, string> = {
	add: "bg-accent-500/[0.07]",
	del: "bg-err-500/[0.07]",
	ctx: "",
};
const ROW_TEXT: Record<string, string> = {
	add: "text-accent-300/70",
	del: "text-err-300/60",
	ctx: "text-ink-400",
};
// Emphasized (changed-word) inner highlight — brighter bg + full-opacity text.
const EMPH_CLS: Record<string, string> = {
	add: "bg-accent-500/20 text-accent-300",
	del: "bg-err-500/20 text-err-300",
};

const STATUS_META: Record<string, { label: string; cls: string }> = {
	M: { label: "M", cls: "bg-accent-500/15 text-accent-300" },
	A: { label: "A", cls: "bg-info-400/15 text-info-400" },
	D: { label: "D", cls: "bg-err-500/15 text-err-400" },
	R: { label: "R", cls: "bg-accent-500/15 text-accent-300" },
	C: { label: "C", cls: "bg-accent-500/15 text-accent-300" },
	"?": { label: "U", cls: "bg-ink-600/40 text-ink-400" },
};

const gutter =
	"w-[3.5ch] shrink-0 text-right font-mono text-[10.5px] text-ink-700 select-none";

/** Render word-level segments; emphasized words get an inner highlight span. */
function Segments({
	segs,
	kind,
}: {
	segs: Seg[] | undefined;
	kind: "add" | "del";
}): React.JSX.Element | null {
	if (!segs || segs.length === 0) return null;
	return (
		<>
			{segs.map((s, i) =>
				s.e ? (
					<mark key={i} className={EMPH_CLS[kind]}>
						{s.t}
					</mark>
				) : (
					<span key={i}>{s.t}</span>
				),
			)}
		</>
	);
}

function Row({
	row,
	wrap,
}: {
	row: DiffRow;
	wrap: boolean;
}): React.JSX.Element {
	const ws = wrap ? "whitespace-pre-wrap break-words" : "whitespace-pre";
	const rowW = wrap ? "" : "w-max min-w-full";
	if (row.kind === "add" || row.kind === "del" || row.kind === "ctx") {
		const k = row.kind;
		return (
			<div className={`flex items-stretch ${ROW_BG[k]} ${rowW}`}>
				{/* Sign column */}
				<span
					className={`flex w-[1.5ch] shrink-0 items-center justify-center font-mono text-[11px] ${SIGN_CLS[k]} select-none`}
				>
					{SIGN[k]}
				</span>
				{/* Line-number gutter */}
				<span className={`${gutter} border-r border-ink-800/50 pr-1`}>
					{row.oldNo ?? ""}
				</span>
				<span className={`${gutter} border-r border-ink-800/50 pr-1`}>
					{row.newNo ?? ""}
				</span>
				{/* Content */}
				<span className={`min-w-0 flex-1 pl-2 ${ws} ${ROW_TEXT[k]}`}>
					{k === "add" || k === "del" ? (
						row.segs ? (
							<Segments segs={row.segs} kind={k} />
						) : (
							row.text
						)
					) : (
						row.text
					)}
				</span>
			</div>
		);
	}
	// Hunk / file / meta rows — full width, no gutter
	const cls =
		row.kind === "hunk"
			? "bg-ink-900/60 text-ink-500 border-y border-ink-800/50"
			: "text-ink-600";
	return (
		<div className={`flex items-baseline px-2 py-0.5 ${cls} ${rowW}`}>
			<span className={`min-w-0 flex-1 ${ws} font-mono text-[11px]`}>
				{row.text || " "}
			</span>
		</div>
	);
}

// ── Split view: pair del/add lines into left/right columns ──

type ContentRow = Extract<DiffRow, { kind: "add" | "del" | "ctx" }>;

type SplitPair =
	| { kind: "full"; row: DiffRow }
	| { kind: "pair"; left: ContentRow | null; right: ContentRow | null };

/** Group consecutive ctx/del/add rows into aligned left/right pairs. */
function toSplitPairs(rows: DiffRow[]): SplitPair[] {
	const out: SplitPair[] = [];
	let i = 0;
	while (i < rows.length) {
		const r = rows[i]!;
		if (r.kind !== "add" && r.kind !== "del" && r.kind !== "ctx") {
			out.push({ kind: "full", row: r });
			i++;
			continue;
		}
		// Collect a run of content rows
		const run: ContentRow[] = [];
		while (
			i < rows.length &&
			(rows[i]!.kind === "add" ||
				rows[i]!.kind === "del" ||
				rows[i]!.kind === "ctx")
		) {
			run.push(rows[i]! as ContentRow);
			i++;
		}
		// Walk the run: ctx → both sides; del+add blocks → pair up
		let j = 0;
		while (j < run.length) {
			const cur = run[j]!;
			if (cur.kind === "ctx") {
				out.push({ kind: "pair", left: cur, right: cur });
				j++;
				continue;
			}
			const dels: ContentRow[] = [];
			const adds: ContentRow[] = [];
			while (j < run.length && run[j]!.kind === "del") dels.push(run[j++]!);
			while (j < run.length && run[j]!.kind === "add") adds.push(run[j++]!);
			const max = Math.max(dels.length, adds.length);
			for (let k = 0; k < max; k++)
				out.push({
					kind: "pair",
					left: dels[k] ?? null,
					right: adds[k] ?? null,
				});
		}
	}
	return out;
}

/** One half of a split pair (left=old or right=new). */
function SplitHalf({
	row,
	side,
	ws,
	fill = true,
}: {
	row: ContentRow | null;
	side: "old" | "new";
	ws: string;
	/** true: half of a pair row (50% width); false: full-width row inside a pane */
	fill?: boolean;
}): React.JSX.Element {
	// In a pane (no-wrap split) the row sizes to its content so the pane can
	// scroll horizontally; in a pair it fills exactly half the row width.
	const root = fill
		? "flex flex-1 items-stretch"
		: "flex w-max min-w-full items-stretch";
	// Empty placeholder for unpaired lines
	if (!row) {
		return (
			<div className={`${root} bg-ink-900/30`}>
				<span className="flex w-[1.5ch] shrink-0 items-center justify-center font-mono text-[11px] text-ink-800 select-none">
					{" "}
				</span>
				<span className={`${gutter} border-r border-ink-800/50 pr-1`}> </span>
				<span className={`min-w-0 flex-1 pl-2 ${ws}`}> </span>
			</div>
		);
	}
	if (row.kind === "ctx") {
		return (
			<div className={`${root}`}>
				<span className="flex w-[1.5ch] shrink-0 items-center justify-center font-mono text-[11px] text-ink-800 select-none">
					{" "}
				</span>
				<span className={`${gutter} border-r border-ink-800/50 pr-1`}>
					{side === "old" ? (row.oldNo ?? "") : (row.newNo ?? "")}
				</span>
				<span className={`min-w-0 flex-1 pl-2 ${ws} ${ROW_TEXT.ctx}`}>
					{row.text}
				</span>
			</div>
		);
	}
	const k = row.kind; // "del" on left, "add" on right
	return (
		<div className={`${root} ${ROW_BG[k]}`}>
			<span
				className={`flex w-[1.5ch] shrink-0 items-center justify-center font-mono text-[11px] ${SIGN_CLS[k]} select-none`}
			>
				{SIGN[k]}
			</span>
			<span className={`${gutter} border-r border-ink-800/50 pr-1`}>
				{side === "old" ? (row.oldNo ?? "") : (row.newNo ?? "")}
			</span>
			<span className={`min-w-0 flex-1 pl-2 ${ws} ${ROW_TEXT[k]}`}>
				{row.segs ? <Segments segs={row.segs} kind={k} /> : row.text}
			</span>
		</div>
	);
}

/** Single-file diff view (hermes-style line-level render). */
function FileDiff({
	path,
	onBack,
	showBack,
	wrap,
}: {
	path: string;
	onBack: () => void;
	showBack: boolean;
	wrap: boolean;
}): React.JSX.Element {
	const [diff, setDiff] = useState<string | null>(null);
	const [loading, setLoading] = useState(true);
	const [err, setErr] = useState<string | null>(null);
	const [copied, setCopied] = useState(false);
	const [split, setSplit] = useState(
		() => localStorage.getItem("pi-plus:diff-split") === "true",
	);
	const toggleSplit = () => {
		setSplit((prev) => {
			const next = !prev;
			localStorage.setItem("pi-plus:diff-split", String(next));
			return next;
		});
	};

	useEffect(() => {
		let alive = true;
		setLoading(true);
		setErr(null);
		setDiff(null);
		if (!window.pi || !path) {
			setLoading(false);
			return;
		}
		window.pi
			.gitDiffFile(path)
			.then((res) => {
				if (!alive) return;
				if (res.ok) setDiff(res.diff);
				else setErr(res.error);
			})
			.finally(() => alive && setLoading(false));
		return () => {
			alive = false;
		};
	}, [path]);

	const rows = useMemo(() => (diff ? parseDiff(diff) : []), [diff]);

	// A diff is "too large" to render as DOM rows — judge by PARSED ROW COUNT,
	// not bytes (a 2 MB single-line diff is fine; a 300 KB 50k-line diff would
	// mount tens of thousands of rows, twice over in split mode). Degrades to
	// the plain <pre> view. The byte guard stays for pathological blobs.
	const MAX_RENDER_ROWS = 10_000;
	const tooLarge =
		rows.length > MAX_RENDER_ROWS || (diff?.length ?? 0) > 2 * 1024 * 1024;
	const splitPairs = useMemo(
		() => (split && !tooLarge && rows.length ? toSplitPairs(rows) : []),
		[rows, split, tooLarge],
	);

	// Pinned per-pane scrollbars (split + no-wrap): pane content is clipped
	// (overflow-hidden) and each track in the strip below mirrors its
	// scrollLeft into its pane. Track width = pane content width, re-measured
	// whenever the diff changes — the only thing that changes it (pane width
	// only matters when there is no overflow, i.e. no scrollbar at all).
	const leftRef = useRef<HTMLDivElement | null>(null);
	const rightRef = useRef<HTMLDivElement | null>(null);
	const leftTrackRef = useRef<HTMLDivElement | null>(null);
	const rightTrackRef = useRef<HTMLDivElement | null>(null);
	const [leftW, setLeftW] = useState(0);
	const [rightW, setRightW] = useState(0);
	useLayoutEffect(() => {
		setLeftW(leftRef.current?.scrollWidth ?? 0);
		setRightW(rightRef.current?.scrollWidth ?? 0);
	}, [splitPairs, wrap]);

	return (
		<div className="flex min-h-0 flex-1 flex-col">
			{/* Header: back + path + copy */}
			<div className="flex items-center gap-1.5 border-b border-ink-700/50 px-2 py-1.5">
				{showBack && (
					<button
						onClick={onBack}
						className="flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-ink-500 transition-colors hover:bg-ink-700/40 hover:text-ink-300"
						title="All changes"
					>
						<IconArrowLeft size={12} />
					</button>
				)}
				<span className="min-w-0 flex-1 truncate font-mono text-[11px] text-ink-400">
					{path}
				</span>
				{diff && (
					<button
						onClick={() => {
							void navigator.clipboard.writeText(diff);
							setCopied(true);
							setTimeout(() => setCopied(false), 1200);
						}}
						className="flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-ink-500 transition-colors hover:bg-ink-700/40 hover:text-ink-300"
						title="Copy diff"
					>
						{copied ? (
							<IconCheck size={12} className="text-accent-400" />
						) : (
							<IconCopy size={12} />
						)}
					</button>
				)}
				{/* Unified / Split toggle */}
				<div className="flex shrink-0 items-center gap-px rounded border border-ink-700/50">
					<button
						onClick={() => split && toggleSplit()}
						title={t("unified")}
						className={`flex items-center gap-1 rounded-l px-1.5 py-0.5 text-[11px] transition-colors ${
							!split
								? "bg-ink-700 text-ink-200"
								: "text-ink-500 hover:bg-ink-700/40 hover:text-ink-300"
						}`}
					>
						<IconList size={12} />
					</button>
					<button
						onClick={() => !split && toggleSplit()}
						title={t("split")}
						className={`flex items-center gap-1 rounded-r px-1.5 py-0.5 text-[11px] transition-colors ${
							split
								? "bg-ink-700 text-ink-200"
								: "text-ink-500 hover:bg-ink-700/40 hover:text-ink-300"
						}`}
					>
						<IconColumns2 size={12} />
					</button>
				</div>
			</div>

			{loading ? (
				<div className="flex h-full flex-col items-center justify-center gap-2 p-6">
					<IconFileDiff size={24} className="animate-pulse text-ink-700" />
					<div className="text-[12px] text-ink-500">Loading diff…</div>
				</div>
			) : err ? (
				<div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center">
					<IconFileDiff size={24} className="text-ink-700" />
					<div className="text-[12px] text-ink-500">No diff for {path}</div>
					<div className="max-w-[280px] text-[11px] text-ink-600">{err}</div>
				</div>
			) : !diff ? (
				<div className="flex h-full flex-col items-center justify-center gap-2 p-6">
					<IconFileDiff size={24} className="text-ink-700" />
					<div className="text-[12px] text-ink-500">No changes vs HEAD</div>
					<div className="text-[11px] text-ink-600">
						This file has no uncommitted git diff.
					</div>
				</div>
			) : tooLarge ? (
				<pre className="min-h-0 flex-1 overflow-auto p-3 font-mono text-[12px] leading-relaxed whitespace-pre-wrap">
					{diff}
				</pre>
			) : split ? (
				wrap ? (
					<div className="min-h-0 flex-1 overflow-auto py-1 font-mono text-[12px] leading-relaxed">
						{/* Wrap mode: per-pair rows, both halves stretched to the pair
						   height so wrapped lines stay vertically aligned. */}
						{splitPairs.map((p, i) =>
							p.kind === "full" ? (
								<Row key={i} row={p.row} wrap={wrap} />
							) : (
								<div
									key={i}
									className="flex items-stretch border-b border-ink-900/30"
								>
									<SplitHalf
										row={p.left}
										side="old"
										ws="whitespace-pre-wrap break-words"
									/>
									<div className="w-px shrink-0 bg-ink-800/50" />
									<SplitHalf
										row={p.right}
										side="new"
										ws="whitespace-pre-wrap break-words"
									/>
								</div>
							),
						)}
					</div>
				) : (
					// No-wrap split: two panes with per-pane horizontal scrollbars
					// pinned to the frame's bottom edge (always visible while
					// scrolling). Pane content is clipped and follows its track;
					// vertical scroll stays shared so rows stay aligned. Hunk
					// headers render in both panes (full-width rows, identical on
					// each side).
					<div className="flex min-h-0 flex-1 flex-col font-mono text-[12px] leading-relaxed">
						<div className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden py-1">
							<div className="flex items-stretch">
								<div ref={leftRef} className="min-w-0 flex-1 overflow-hidden">
									{splitPairs.map((p, i) =>
										p.kind === "full" ? (
											<Row key={i} row={p.row} wrap={false} />
										) : (
											<SplitHalf
												key={i}
												row={p.left}
												side="old"
												ws="whitespace-pre"
												fill={false}
											/>
										),
									)}
								</div>
								<div className="w-px shrink-0 bg-ink-800/50" />
								<div ref={rightRef} className="min-w-0 flex-1 overflow-hidden">
									{splitPairs.map((p, i) =>
										p.kind === "full" ? (
											<Row key={i} row={p.row} wrap={false} />
										) : (
											<SplitHalf
												key={i}
												row={p.right}
												side="new"
												ws="whitespace-pre"
												fill={false}
											/>
										),
									)}
								</div>
							</div>
						</div>
						{/* Pinned per-pane horizontal scrollbars: real scrollers whose
						   scrollLeft is mirrored into their pane, and into each other
						   (proportionally — the panes' content widths differ, so an
						   absolute copy would desync the thumbs). Always visible at
						   the frame's bottom edge, no scrolling to the end needed. */}
						<div className="flex h-4 shrink-0 border-t border-ink-700/50">
							<div
								ref={leftTrackRef}
								onScroll={(e) => {
									const src = e.currentTarget;
									if (leftRef.current)
										leftRef.current.scrollLeft = src.scrollLeft;
									const dest = rightTrackRef.current;
									if (dest) {
										const srcMax = src.scrollWidth - src.clientWidth;
										dest.scrollLeft =
											srcMax > 0
												? (src.scrollLeft / srcMax) *
													(dest.scrollWidth - dest.clientWidth)
												: 0;
									}
								}}
								className="min-w-0 flex-1 overflow-x-auto"
							>
								<div style={{ width: leftW }} className="h-full" />
							</div>
							<div className="w-px shrink-0 bg-ink-800/50" />
							<div
								ref={rightTrackRef}
								onScroll={(e) => {
									const src = e.currentTarget;
									if (rightRef.current)
										rightRef.current.scrollLeft = src.scrollLeft;
									const dest = leftTrackRef.current;
									if (dest) {
										const srcMax = src.scrollWidth - src.clientWidth;
										dest.scrollLeft =
											srcMax > 0
												? (src.scrollLeft / srcMax) *
													(dest.scrollWidth - dest.clientWidth)
												: 0;
									}
								}}
								className="min-w-0 flex-1 overflow-x-auto"
							>
								<div style={{ width: rightW }} className="h-full" />
							</div>
						</div>
					</div>
				)
			) : (
				<div className="min-h-0 flex-1 overflow-auto py-1 font-mono text-[12px] leading-relaxed">
					{rows.map((row, i) => (
						<Row key={i} row={row} wrap={wrap} />
					))}
				</div>
			)}
		</div>
	);
}

/** Overview: all git-changed files (clickable). */
function ChangedFilesOverview({
	onSelect,
}: {
	onSelect: (path: string) => void;
}): React.JSX.Element {
	const [status, setStatus] = useState<Record<string, string>>({});
	const [loading, setLoading] = useState(true);

	const refresh = useCallback(async () => {
		if (!window.pi) {
			setLoading(false);
			return;
		}
		setLoading(true);
		try {
			const res = await window.pi.gitStatus();
			setStatus(res.ok && res.status ? res.status : {});
		} catch {
			setStatus({});
		}
		setLoading(false);
	}, []);

	useEffect(() => {
		void refresh();
	}, [refresh]);

	// Sort: tracked changes (M/A/D/R/C) first, then untracked (??), then by path.
	const entries = useMemo(() => {
		const tracked: Array<[string, string]> = [];
		const untracked: Array<[string, string]> = [];
		for (const [p, code] of Object.entries(status)) {
			if (code === "?") untracked.push([p, code]);
			else tracked.push([p, code]);
		}
		tracked.sort((a, b) => a[0].localeCompare(b[0]));
		untracked.sort((a, b) => a[0].localeCompare(b[0]));
		return [...tracked, ...untracked];
	}, [status]);

	return (
		<div className="flex min-h-0 flex-1 flex-col">
			<div className="flex items-center gap-2 border-b border-ink-700/50 px-3 py-1.5">
				<span className="flex-1 text-[12px] font-medium text-ink-300">
					Changes
				</span>
				<span className="font-mono text-[11px] text-ink-600">
					{entries.length} file{entries.length !== 1 ? "s" : ""}
				</span>
				<button
					onClick={() => void refresh()}
					className="rounded p-1 text-ink-500 transition-colors hover:bg-ink-700/40 hover:text-ink-300"
					title="Refresh"
				>
					<IconRefresh size={13} className={loading ? "animate-spin" : ""} />
				</button>
			</div>

			<div className="min-h-0 flex-1 overflow-auto p-1">
				{loading ? (
					<div className="flex h-full flex-col items-center justify-center gap-2 p-6">
						<IconFileDiff size={24} className="animate-pulse text-ink-700" />
						<div className="text-[12px] text-ink-500">Loading…</div>
					</div>
				) : entries.length === 0 ? (
					<div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center">
						<IconFileDiff size={24} className="text-ink-700" />
						<div className="text-[12px] text-ink-500">No changes</div>
						<div className="text-[11px] text-ink-600">
							The working tree is clean — nothing differs from HEAD.
						</div>
					</div>
				) : (
					entries.map(([p, code]) => {
						const meta = STATUS_META[code] ?? STATUS_META["?"]!;
						return (
							<button
								key={p}
								onClick={() => onSelect(p)}
								className="group flex w-full items-center gap-1.5 rounded px-2 py-1 text-left transition-colors hover:bg-ink-700/40"
							>
								<FileIcon
									name={p.split(/[\\/]/).pop() ?? p}
									size={13}
									className="shrink-0"
								/>
								<span className="min-w-0 flex-1 truncate font-mono text-[12px] text-ink-300 group-hover:text-ink-100">
									{p}
								</span>
								<span
									className={`inline-flex h-[15px] min-w-[15px] shrink-0 items-center justify-center rounded px-0.5 font-mono text-[9px] font-semibold leading-none ${meta.cls}`}
								>
									{meta.label}
								</span>
							</button>
						);
					})
				)}
			</div>
		</div>
	);
}

export function DiffSurface({
	path,
	wrap,
}: {
	path: string;
	wrap: boolean;
}): React.JSX.Element {
	const [selectedPath, setSelectedPath] = useState<string | null>(null);
	// Explicit tab path (from transcript ChangedFilesCard) takes priority over
	// the overview selection; a no-path tab starts in overview mode.
	const effectivePath = path || selectedPath;

	if (!effectivePath) {
		return <ChangedFilesOverview onSelect={setSelectedPath} />;
	}
	return (
		<FileDiff
			path={effectivePath}
			onBack={() => setSelectedPath(null)}
			showBack={!path}
			wrap={wrap}
		/>
	);
}
