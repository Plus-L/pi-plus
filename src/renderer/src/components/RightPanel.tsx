import { memo, useState, useRef, useEffect } from "react";
import {
	IconX,
	IconFileDiff,
	IconTerminal2,
	IconFolder,
	IconPlus,
	IconGlobe,
	IconChevronRight,
	IconRobot,
} from "@tabler/icons-react";
import { TerminalSurface } from "./TerminalSurface";
import { FilesSurface } from "./FilesSurface";
import { BrowserSurface } from "./BrowserSurface";
import { AgentsSurface, type AgentStatus } from "./AgentsSurface";

export type SurfaceKind = "diff" | "terminal" | "files" | "browser" | "agents";

export interface RightTab {
	id: string;
	kind: SurfaceKind;
	path?: string;
}

interface Props {
	tabs: RightTab[];
	activeTab: string | null;
	onActivate: (id: string) => void;
	onClose: (id: string) => void;
	onAddSurface: (kind: SurfaceKind) => void;
	status: AgentStatus;
}

const TAB_ICON: Record<SurfaceKind, React.JSX.Element> = {
	diff: <IconFileDiff size={13} />,
	terminal: <IconTerminal2 size={13} />,
	files: <IconFolder size={13} />,
	browser: <IconGlobe size={13} />,
	agents: <IconRobot size={13} />,
};

function DiffSurface({ path }: { path: string }): React.JSX.Element {
	const [diff, setDiff] = useState<string | null>(null);
	const [loading, setLoading] = useState(true);
	const [err, setErr] = useState<string | null>(null);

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
		<div className="flex-1 overflow-auto p-3">
			<pre className="font-mono text-[12px] leading-relaxed whitespace-pre-wrap">
				{diff.split("\n").map((line, i) => {
					let cls = "text-ink-400";
					if (line.startsWith("+") && !line.startsWith("+++"))
						cls = "bg-accent-500/15 pl-1 text-accent-300";
					else if (line.startsWith("-") && !line.startsWith("---"))
						cls = "bg-err-500/15 pl-1 text-err-300";
					else if (line.startsWith("@@")) cls = "text-ink-500";
					else if (
						line.startsWith("+++") ||
						line.startsWith("---") ||
						/ → /.test(line.slice(0, 60)) // renames: "old.ts -> new.ts"
					)
						cls = "text-ink-500";
					return (
						<span key={i} className={`block ${cls}`}>
							{line}
						</span>
					);
				})}
			</pre>
		</div>
	);
}

/** Tab label; diff tabs show the basename, truncated to 10 chars + ellipsis. */
function tabTitle(t: RightTab): string {
	const raw =
		t.kind === "diff"
			? ((t.path ?? "diff").split(/[\\/]/).pop() ?? "diff")
			: t.kind;
	return raw.length > 10 ? `${raw.slice(0, 10)}…` : raw;
}

const PLACEHOLDER_BARS: {
	kind: SurfaceKind;
	icon: React.JSX.Element;
	title: string;
	desc: string;
}[] = [
	{
		kind: "files",
		icon: <IconFolder size={15} />,
		title: "Files",
		desc: "Browse project files the agent touched",
	},
	{
		kind: "diff",
		icon: <IconFileDiff size={15} />,
		title: "Diff",
		desc: "Review code changes from the latest turn",
	},
	{
		kind: "agents",
		icon: <IconRobot size={15} />,
		title: "Agents",
		desc: "Monitor subagents and parallel work",
	},
	{
		kind: "browser",
		icon: <IconGlobe size={15} />,
		title: "Browser",
		desc: "Preview the app the agent is building",
	},
	{
		kind: "terminal",
		icon: <IconTerminal2 size={15} />,
		title: "Terminal",
		desc: "Run and inspect shell commands",
	},
];

/**
 * t3code RightPanelTabs pattern: right panel is a set of tabbed surfaces.
 * Diff / terminal / files / browser / agents can be open simultaneously.
 */
export const RightPanel = memo(function RightPanel({
	tabs,
	activeTab,
	onActivate,
	onClose,
	onAddSurface,
	status,
}: Props): React.JSX.Element {
	const active = tabs.find((t) => t.id === activeTab) ?? tabs[0];
	const [addOpen, setAddOpen] = useState(false);
	const addRef = useRef<HTMLDivElement>(null);

	// Close the Add dropdown on outside click.
	useEffect(() => {
		if (!addOpen) return;
		const onClick = (e: MouseEvent) => {
			if (addRef.current && !addRef.current.contains(e.target as Node))
				setAddOpen(false);
		};
		document.addEventListener("mousedown", onClick);
		return () => document.removeEventListener("mousedown", onClick);
	}, [addOpen]);

	return (
		<aside className="flex h-full w-full shrink-0 flex-col border-l border-ink-700/50 bg-ink-950">
			{/* Tab bar */}
			<div className="flex items-center border-b border-ink-700/50 bg-ink-950">
				{tabs.map((t) => (
					<div
						key={t.id}
						onClick={() => onActivate(t.id)}
						className={`group flex cursor-pointer items-center gap-1.5 border-r border-ink-700/40 px-3 py-2 text-[11px] transition-colors ${
							t.id === active?.id
								? "bg-ink-900 text-ink-200 shadow-[inset_0_-1px_0_0_var(--color-accent-500)]"
								: "text-ink-500 hover:text-ink-300"
						}`}
					>
						<span className={t.id === active?.id ? "text-accent-400" : ""}>
							{TAB_ICON[t.kind]}
						</span>
						<span
							className="max-w-[120px] truncate"
							title={t.kind === "diff" ? t.path : t.kind}
						>
							{tabTitle(t)}
						</span>
						<button
							onClick={(e) => {
								e.stopPropagation();
								onClose(t.id);
							}}
							className="rounded p-0.5 text-ink-600 opacity-0 transition-opacity group-hover:opacity-100 hover:text-ink-300"
						>
							<IconX size={11} />
						</button>
					</div>
				))}
				<div ref={addRef} className="relative ml-auto">
					<button
						onClick={() => setAddOpen((v) => !v)}
						className="flex items-center gap-1 px-3 py-2 text-[11px] text-ink-500 hover:text-ink-300"
					>
						<IconPlus size={12} /> Add
					</button>
					{addOpen && (
						<div className="absolute right-0 top-full z-50 mt-1 w-44 overflow-hidden rounded-lg border border-ink-700 bg-ink-850 py-1 shadow-[0_8px_32px_rgba(0,0,0,0.25)]">
							<div className="px-3 pt-1 pb-1 text-[10px] font-medium tracking-widest text-ink-600 uppercase">
								Surfaces
							</div>
							{PLACEHOLDER_BARS.map((b) => (
								<button
									key={b.kind}
									onClick={() => {
										setAddOpen(false);
										onAddSurface(b.kind);
									}}
									className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-[12px] text-ink-300 transition-colors hover:bg-ink-700 hover:text-ink-100"
								>
									<span className="shrink-0 text-ink-500">{b.icon}</span>
									{b.title}
								</button>
							))}
						</div>
					)}
				</div>
			</div>

			{/* Active surface, or placeholder bars when empty */}
			{tabs.length === 0 ? (
				<div className="flex flex-1 flex-col gap-2 overflow-y-auto p-3">
					<div className="px-1 text-[10px] font-medium tracking-widest text-ink-600 uppercase">
						Surfaces
					</div>
					{PLACEHOLDER_BARS.map((b) => (
						<button
							key={b.kind}
							onClick={() => onAddSurface(b.kind)}
							className="group flex items-center gap-2.5 rounded-lg border border-ink-700 bg-ink-900 px-3 py-2.5 text-left transition-colors hover:border-ink-600 hover:bg-ink-800"
						>
							<span className="shrink-0 text-ink-500">{b.icon}</span>
							<span className="flex-1">
								<span className="block text-[12px] font-medium text-ink-200">
									{b.title}
								</span>
								<span className="block text-[11px] text-ink-600">{b.desc}</span>
							</span>
							<IconChevronRight
								size={13}
								className="text-ink-600 transition-transform group-hover:translate-x-0.5"
							/>
						</button>
					))}
				</div>
			) : active?.kind === "diff" ? (
				<DiffSurface path={active.path ?? ""} />
			) : active?.kind === "terminal" ? (
				<TerminalSurface />
			) : active?.kind === "files" ? (
				<FilesSurface />
			) : active?.kind === "browser" ? (
				<BrowserSurface />
			) : active?.kind === "agents" ? (
				<AgentsSurface status={status} />
			) : null}
		</aside>
	);
});
