import { memo, useState, useRef, useEffect } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { SPRINGS } from "../motionTokens";
import { useEscapeClose } from "./useEscapeClose";
import {
	IconX,
	IconFileDiff,
	IconTerminal2,
	IconFolder,
	IconPlus,
	IconGlobe,
	IconChevronRight,
	IconRobot,
	IconGitBranch,
} from "@tabler/icons-react";
import { TerminalSurface } from "./TerminalSurface";
import { FilesSurface } from "./FilesSurface";
import { BrowserSurface } from "./BrowserSurface";
import { DiffSurface } from "./DiffSurface";
import { AgentsSurface, type AgentStatus } from "./AgentsSurface";
import { BranchesSurface } from "./BranchesSurface";
import { t } from "../i18n";

export type SurfaceKind =
	| "diff"
	| "terminal"
	| "files"
	| "browser"
	| "agents"
	| "branches";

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
	diffWrap: boolean;
	/** Branch surface: clone the current branch (pi clone). */
	onClone: () => void;
	/** Branch surface: open the fork picker. */
	onFork: () => void;
	/** Branch surface: bumped to force a tree refresh (after fork/clone/turn). */
	branchRefreshKey: number;
	/**
	 * Current UI language. NOT read for rendering (labels use the t() i18n
	 * singleton) — it exists only to break the memo's equality when the
	 * language changes, so the tab labels re-render with the new language.
	 */
	lang: string;
}

const TAB_ICON: Record<SurfaceKind, React.JSX.Element> = {
	diff: <IconFileDiff size={13} />,
	terminal: <IconTerminal2 size={13} />,
	files: <IconFolder size={13} />,
	browser: <IconGlobe size={13} />,
	agents: <IconRobot size={13} />,
	branches: <IconGitBranch size={13} />,
};

/** Tab label; CSS owns visual truncation while title retains the full path. */
function tabTitle(tab: RightTab): string {
	return tab.kind === "diff"
		? ((tab.path ?? "diff").split(/[\\/]/).pop() ?? "diff")
		: t(tab.kind);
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
	{
		kind: "branches",
		icon: <IconGitBranch size={15} />,
		title: "Branches",
		desc: "Browse the session branch tree, clone or fork",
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
	diffWrap,
	onClone,
	onFork,
	branchRefreshKey,
	lang: _lang,
}: Props): React.JSX.Element {
	const active = tabs.find((t) => t.id === activeTab) ?? tabs[0];
	const [addOpen, setAddOpen] = useState(false);
	const addRef = useRef<HTMLDivElement>(null);
	const reduce = useReducedMotion();
	useEscapeClose(addOpen, () => setAddOpen(false));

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
					className={`group relative flex cursor-pointer items-center gap-1.5 border-r border-ink-700/40 px-3 py-2 text-[11px] transition-colors ${
						t.id === active?.id
							? "bg-ink-900 text-ink-200"
							: "text-ink-500 hover:text-ink-300"
					}`}
				>
					{/* Active accent bar slides between tabs (transform-based) */}
					{t.id === active?.id &&
						(reduce ? (
							<span className="absolute inset-x-0 bottom-0 h-[2px] bg-accent-500" />
						) : (
							<motion.span
								layoutId="right-tab-accent"
								className="absolute inset-x-0 bottom-0 h-[2px] bg-accent-500"
								transition={SPRINGS.marker}
							/>
						))}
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
						<IconPlus size={12} /> {t("add")}
					</button>
					<AnimatePresence>
						{addOpen && (
							<motion.div
								initial={reduce ? false : { opacity: 0, y: -6, scale: 0.98 }}
								animate={{ opacity: 1, y: 0, scale: 1 }}
								exit={reduce ? { opacity: 0 } : { opacity: 0, y: -4, scale: 0.99 }}
								transition={
									reduce
										? { duration: 0 }
										: SPRINGS.pop
								}
								style={{ transformOrigin: "100% 0" }}
									className="surface-popover absolute right-0 top-full z-50 mt-1 w-44 overflow-hidden py-1"
							>
								<div className="px-3 pt-1 pb-1 text-[10px] font-medium tracking-widest text-ink-600 uppercase">
									{t("surfaces")}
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
										{t(b.kind)}
									</button>
								))}
							</motion.div>
						)}
					</AnimatePresence>
				</div>
			</div>

			{/* Active surface, or placeholder bars when empty */}
			{tabs.length === 0 ? (
				<div className="flex flex-1 flex-col gap-2 overflow-y-auto p-3">
					<div className="px-1 text-[10px] font-medium tracking-widest text-ink-600 uppercase">
						{t("surfaces")}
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
									{t(b.kind)}
								</span>
								<span className="block text-[11px] text-ink-600">
									{t(b.kind + "_desc")}
								</span>
							</span>
							<IconChevronRight
								size={13}
								className="text-ink-600 transition-transform group-hover:translate-x-0.5"
							/>
						</button>
					))}
				</div>
			) : active?.kind === "diff" ? (
				<DiffSurface path={active.path ?? ""} wrap={diffWrap} />
			) : active?.kind === "terminal" ? (
				<TerminalSurface />
			) : active?.kind === "files" ? (
				<FilesSurface />
			) : active?.kind === "browser" ? (
				<BrowserSurface />
			) : active?.kind === "agents" ? (
				<AgentsSurface status={status} />
			) : active?.kind === "branches" ? (
				<BranchesSurface
					onClone={onClone}
					onFork={onFork}
					refreshKey={branchRefreshKey}
				/>
			) : null}
		</aside>
	);
});
