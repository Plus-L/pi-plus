import { memo, useMemo, useState } from "react";
import {
	IconPlus,
	IconSearch,
	IconX,
	IconStack2,
	IconSettings,
	IconFolderOpen,
	IconChevronRight,
} from "@tabler/icons-react";

export interface SessionInfo {
	path: string;
	name: string;
	cwd?: string;
	updatedAt: number;
	messageCount?: number;
}

interface Props {
	activeId: string;
	onSelect: (path: string) => void;
	onNewSession: () => void;
	/** Start a brand-new session in the given project (cwd). */
	onNewProjectSession: (cwd: string) => void;
	onOpenSettings: () => void;
	sessions: SessionInfo[];
}

function formatTime(ms: number): string {
	if (!ms) return "";
	const d = new Date(ms);
	const now = new Date();
	const sameDay = d.toDateString() === now.toDateString();
	return sameDay
		? d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
		: d.toLocaleDateString([], { month: "short", day: "numeric" });
}

/** Group sessions by working directory (project). Cwd basename = project name. */
function groupByProject(
	sessions: SessionInfo[],
): { name: string; cwd: string; sessions: SessionInfo[] }[] {
	const map = new Map<string, SessionInfo[]>();
	for (const s of sessions) {
		const cwd = s.cwd ?? "";
		const arr = map.get(cwd) ?? [];
		arr.push(s);
		map.set(cwd, arr);
	}
	return Array.from(map.entries()).map(([cwd, list]) => ({
		name: cwd ? cwd.split(/[\\/]/).pop() || cwd : "Sessions",
		cwd,
		sessions: list.sort((a, b) => b.updatedAt - a.updatedAt),
	}));
}

/**
 * Left rail grouped by project (pi's real model: sessions belong to a cwd).
 * Project = collapsible folder, sessions nested below. Settings pinned bottom.
 */
export function SessionSidebar({
	activeId,
	onSelect,
	onNewSession,
	onNewProjectSession,
	onOpenSettings,
	sessions,
}: Props): React.JSX.Element {
	const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
	const [query, setQuery] = useState("");

	// Filter sessions by name, then regroup (drop empty projects).
	// Query stays local — typing re-renders only this subtree.
	const projects = useMemo(() => {
		const q = query.trim().toLowerCase();
		const scoped = q
			? sessions.filter((s) => s.name.toLowerCase().includes(q))
			: sessions;
		return groupByProject(scoped).filter((p) => p.sessions.length > 0);
	}, [sessions, query]);

	function toggleProject(cwd: string): void {
		setCollapsed((prev) => {
			const next = new Set(prev);
			if (next.has(cwd)) next.delete(cwd);
			else next.add(cwd);
			return next;
		});
	}

	return (
		<aside className="flex h-full w-full shrink-0 flex-col border-r border-ink-700/50 bg-ink-900">
			{/* Search + new session (t3code pattern: no brand, tools on top) */}
			<div className="flex items-center gap-1.5 px-3 pt-3 pb-2">
				<div className="flex h-8 flex-1 items-center gap-1.5 rounded-md border border-ink-700/60 bg-ink-850 px-2.5 transition-colors focus-within:border-ink-600">
					<IconSearch size={14} className="shrink-0 text-ink-500" />
					<input
						value={query}
						onChange={(e) => setQuery(e.target.value)}
						placeholder="Search sessions"
						className="w-full min-w-0 flex-1 bg-transparent text-[12px] text-ink-100 placeholder:text-ink-500 focus:outline-none"
					/>
					{query && (
						<button
							onClick={() => setQuery("")}
							className="shrink-0 rounded text-ink-500 hover:text-ink-200"
							title="Clear search"
						>
							<IconX size={14} />
						</button>
					)}
				</div>
				<button
					onClick={onNewSession}
					className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-ink-700/60 bg-ink-850 text-ink-300 transition-colors hover:border-ink-600 hover:text-ink-100"
					title="New session"
				>
					<IconPlus size={16} />
				</button>
			</div>

			{/* Projects (folders) with sessions nested */}
			<div className="flex-1 overflow-y-auto px-2 pb-2">
				<div className="px-2 pb-1 text-[10px] font-medium tracking-widest text-ink-500 uppercase">
					{sessions.length === 0 ? "No sessions" : "Projects"}
				</div>
				{projects.map((project) => {
					const isCollapsed = collapsed.has(project.cwd);
					const hasActive = project.sessions.some((s) => s.path === activeId);
					return (
						<div key={project.cwd || "root"} className="mb-1">
							{/* Project folder header — toggle on the left, a hover "+"
							    affordance on the right for a new session in this project. */}
							<div
								className={`group flex w-full items-center gap-1.5 rounded-md px-2 py-1.5 transition-colors ${
									hasActive ? "bg-ink-700/50" : "hover:bg-ink-700/40"
								}`}
								title={project.cwd || undefined}
							>
								<button
									onClick={() => toggleProject(project.cwd)}
									className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
								>
									<IconChevronRight
										size={12}
										className={`shrink-0 text-ink-600 transition-transform ${isCollapsed ? "" : "rotate-90"}`}
									/>
									<IconFolderOpen size={13} className="shrink-0 text-ink-500" />
									<span
										className={`truncate text-[12px] ${hasActive ? "text-ink-100" : "text-ink-300"}`}
									>
										{project.name}
									</span>
								</button>
								{/* Session count by default; the "+" takes its place on hover. */}
								<span className="ml-auto flex shrink-0 items-center gap-0.5">
									<span className="font-mono text-[10px] text-ink-600 group-hover:hidden">
										{project.sessions.length}
									</span>
									<button
										onClick={() => onNewProjectSession(project.cwd)}
										className="hidden rounded p-0.5 text-ink-400 transition-colors hover:text-accent-400 group-hover:block"
										title={`New session in ${project.name}`}
									>
										<IconPlus size={14} />
									</button>
								</span>
							</div>

							{/* Sessions under this project */}
							{!isCollapsed && (
								<div className="ml-3 mt-0.5 border-l border-ink-700/30 pl-2">
									{project.sessions.map((s) => (
										<button
											key={s.path}
											onClick={() => onSelect(s.path)}
											className={`group relative mb-0.5 flex w-full flex-col rounded-md px-2 py-1.5 text-left transition-colors ${
												s.path === activeId
													? "bg-ink-700/70"
													: "hover:bg-ink-700/40"
											}`}
										>
											{/* Active marker: the single accent moment in the rail */}
											{s.path === activeId && (
												<span className="absolute top-1/2 -left-[9px] h-4 w-[2px] -translate-y-1/2 rounded-full bg-accent-400" />
											)}
											<div className="flex items-center justify-between gap-2">
												<span
													className={`truncate text-[12px] ${s.path === activeId ? "text-ink-100" : "text-ink-200"}`}
												>
													{s.name}
												</span>
												<span className="shrink-0 text-[10px] text-ink-500">
													{formatTime(s.updatedAt)}
												</span>
											</div>
											{s.messageCount !== undefined && (
												<div className="mt-0.5 flex items-center gap-1 text-[10px] text-ink-500">
													<IconStack2 size={10} />
													<span className="truncate font-mono">
														{s.messageCount} messages
													</span>
												</div>
											)}
										</button>
									))}
								</div>
							)}
						</div>
					);
				})}
			</div>

			{/* Bottom: settings (t3code sidebar footer pattern) */}
			<div className="border-t border-ink-700/50 px-2 py-2">
				<button
					onClick={onOpenSettings}
					className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-[12px] text-ink-400 transition-colors hover:bg-ink-700 hover:text-ink-200"
				>
					<IconSettings size={13} />
					Settings
				</button>
			</div>
		</aside>
	);
}

// Skip re-render during streaming unless the session list or active selection
// changed. The callbacks are recreated each App render but only re-read state
// (sessions/cwd/engineReady/tabs) that changes in lockstep with `sessions` /
// `activeId`, so ignoring them here is safe and keeps the rail cheap per token.
function sidebarEqual(prev: Props, next: Props): boolean {
	return prev.sessions === next.sessions && prev.activeId === next.activeId;
}

export const SessionSidebarMemo = memo(SessionSidebar, sidebarEqual);
