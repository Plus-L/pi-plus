import { useEffect, useMemo, useState } from "react";
import { IconCopy, IconCheck, IconFileDiff } from "@tabler/icons-react";
import { parseDiff, type DiffRow } from "../diffParse";

/**
 * Diff surface: real `git diff` vs HEAD for one file, rendered hermes-style
 * (line-level, not raw pre): per-line +/- background tint, dimmed context,
 * muted hunk/file headers, and old/new line-number gutters.
 *
 * The parser lives in `diffParse.ts` (pure, node-runnable) — test_diff.ts
 * exercises it. Parsing is memoized on the raw diff, so re-renders never
 * re-parse.
 */

const ROW_CLS: Record<DiffRow["kind"], string> = {
	add: "bg-accent-500/15 text-accent-200",
	del: "bg-err-500/15 text-err-300",
	ctx: "text-ink-400",
	hunk: "bg-ink-900/70 text-ink-500",
	file: "text-ink-600",
	meta: "text-ink-600 italic",
};

function Row({ row }: { row: DiffRow }): React.JSX.Element {
	const gutter =
		"w-[3ch] shrink-0 text-right text-[11px] text-ink-700 select-none";
	if (row.kind === "add" || row.kind === "del" || row.kind === "ctx") {
		return (
			<div className={`flex items-baseline ${ROW_CLS[row.kind]}`}>
				<span className={gutter}>{row.oldNo ?? ""}</span>
				<span className={gutter}>{row.newNo ?? ""}</span>
				<span className="min-w-0 flex-1 whitespace-pre-wrap break-words">
					{row.text}
				</span>
			</div>
		);
	}
	return (
		<div className={`flex items-baseline ${ROW_CLS[row.kind]}`}>
			<span className={gutter} />
			<span className={gutter} />
			<span className="min-w-0 flex-1 whitespace-pre-wrap break-words">
				{row.text || " "}
			</span>
		</div>
	);
}

export function DiffSurface({ path }: { path: string }): React.JSX.Element {
	const [diff, setDiff] = useState<string | null>(null);
	const [loading, setLoading] = useState(true);
	const [err, setErr] = useState<string | null>(null);
	const [copied, setCopied] = useState(false);

	useEffect(() => {
		let alive = true;
		setLoading(true);
		setErr(null);
		setDiff(null);
		if (!window.pi) {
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

	if (loading) {
		return (
			<div className="flex h-full flex-col items-center justify-center gap-2 p-6">
				<IconFileDiff size={24} className="animate-pulse text-ink-700" />
				<div className="text-[12px] text-ink-500">Loading diff…</div>
			</div>
		);
	}

	if (err) {
		return (
			<div className="flex h-full flex-col items-center justify-center gap-2 p-6 text-center">
				<IconFileDiff size={24} className="text-ink-700" />
				<div className="text-[12px] text-ink-500">No diff for {path}</div>
				<div className="max-w-[280px] text-[11px] text-ink-600">{err}</div>
			</div>
		);
	}

	if (!diff) {
		return (
			<div className="flex h-full flex-col items-center justify-center gap-2 p-6">
				<IconFileDiff size={24} className="text-ink-700" />
				<div className="text-[12px] text-ink-500">No changes vs HEAD</div>
				<div className="text-[11px] text-ink-600">
					This file has no uncommitted git diff.
				</div>
			</div>
		);
	}

	return (
		<div className="flex min-h-0 flex-1 flex-col">
			<div className="flex items-center gap-2 border-b border-ink-700/50 px-3 py-1.5">
				<span className="min-w-0 flex-1 truncate font-mono text-[11px] text-ink-500">
					{path}
				</span>
				<button
					onClick={() => {
						void navigator.clipboard.writeText(diff);
						setCopied(true);
						setTimeout(() => setCopied(false), 1200);
					}}
					className="flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] text-ink-500 transition-colors hover:bg-ink-700/40 hover:text-ink-300"
					title="Copy diff"
				>
					{copied ? (
						<IconCheck size={12} className="text-accent-400" />
					) : (
						<IconCopy size={12} />
					)}
					Copy
				</button>
			</div>
			{tooLarge ? (
				<pre className="min-h-0 flex-1 overflow-auto p-3 font-mono text-[12px] leading-relaxed whitespace-pre-wrap">
					{diff}
				</pre>
			) : (
				<div className="min-h-0 flex-1 overflow-auto py-1 font-mono text-[12px] leading-relaxed">
					{rows.map((row, i) => (
						<Row key={i} row={row} />
					))}
				</div>
			)}
		</div>
	);
}
