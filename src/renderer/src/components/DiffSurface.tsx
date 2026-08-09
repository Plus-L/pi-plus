import { useCallback, useEffect, useMemo, useState } from "react";
import {
	IconCopy,
	IconCheck,
	IconFileDiff,
	IconArrowLeft,
	IconRefresh,
} from "@tabler/icons-react";
import { parseDiff, type DiffRow, type Seg } from "../diffParse";
import { FileIcon } from "./fileIcons";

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

function Row({ row, wrap }: { row: DiffRow; wrap: boolean }): React.JSX.Element {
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
				<span
					className={`min-w-0 flex-1 pl-2 ${ws} ${ROW_TEXT[k]}`}
				>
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
	const tooLarge = (diff?.length ?? 0) > 2 * 1024 * 1024;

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
