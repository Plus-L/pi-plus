import { memo, useEffect, useMemo, useRef, useState } from "react";
import { motion, useReducedMotion, AnimatePresence } from "motion/react";
import { useEscapeClose } from "./useEscapeClose";
import {
	IconPlus,
	IconSearch,
	IconX,
	IconStack2,
	IconSettings,
	IconFolderOpen,
	IconChevronRight,
	IconChevronsDownLeft,
	IconTrash,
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
	onDeleteSession: (path: string) => void;
	onDeleteProject: (cwd: string) => void;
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
	onDeleteSession,
	onDeleteProject,
	sessions,
}: Props): React.JSX.Element {
	const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
	const [query, setQuery] = useState("");
	// Pending destructive action awaiting confirmation in the dialog.
	const [pending, setPending] = useState<{
		kind: "session" | "project";
		name: string;
		/** session: file path; project: cwd */
		target: string;
		count: number;
	} | null>(null);
	// Close the confirm dialog on Escape / click-outside (gated to when open).
	useEscapeClose(pending !== null, () => setPending(null));
	const reduce = useReducedMotion();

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

	// ------------------------------------------------------------------
	// Persist the last-open project; restore it (and only it) on restart.
	// ------------------------------------------------------------------
	const LAST_PROJECT_KEY = "pi-plus:last-project";
	// Read once at mount; the restore effect runs only the first time real
	// projects appear, so later toggle/search changes are never overridden.
	let restoredProject = null;
	try {
		restoredProject = localStorage.getItem(LAST_PROJECT_KEY);
	} catch {
		/* ignore */
	}
	const restoredProjectRef = useRef<string | null>(restoredProject);
	const didRestoreRef = useRef(false);
	useEffect(() => {
		if (didRestoreRef.current || projects.length === 0) return;
		didRestoreRef.current = true;
		const saved = restoredProjectRef.current;
		// Only the saved project stays expanded; collapse every other. On a
		// first-ever launch (no saved project yet) leave the default (all open).
		if (saved && projects.some((p) => p.cwd === saved)) {
			setCollapsed(
				new Set(projects.filter((p) => p.cwd !== saved).map((p) => p.cwd)),
			);
		}
		// eslint-disable-next-line react-hooks/exhaustive-deps -- one-shot on first load
	}, [projects]);

	// Remember which project the active session belongs to, so a future restart
	// re-opens just that project. Auto-expanding it keeps actively-opened
	// projects visible in the rail too (a session you switch to shows its folder).
	useEffect(() => {
		const activeCwd =
			activeId && sessions.find((s) => s.path === activeId)?.cwd;
		if (!activeCwd) return;
		try {
			localStorage.setItem(LAST_PROJECT_KEY, activeCwd);
		} catch {
			/* ignore */
		}
		setCollapsed((prev) => {
			if (!prev.has(activeCwd)) return prev;
			const next = new Set(prev);
			next.delete(activeCwd);
			return next;
		});
	}, [activeId, sessions]);

	// When every visible project is folded, the header affordance flips to
	// "expand all" (clears the set); otherwise it folds them all.
	const allCollapsed =
		projects.length > 0 && projects.every((p) => collapsed.has(p.cwd));
	function toggleAll(): void {
		setCollapsed(allCollapsed ? new Set() : new Set(projects.map((p) => p.cwd)));
	}

	return (
		<aside className="flex h-full w-full shrink-0 flex-col border-r border-ink-700/50 bg-ink-900">
			{/* Search + new session (t3code pattern: no brand, tools on top) */}
			<div className="flex items-center gap-1.5 px-3 pt-3 pb-2">
				<div className="flex h-8 flex-1 items-center gap-1.5 rounded-md border border-ink-700/60 bg-ink-850 px-2.5">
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
				<div className="flex items-center justify-between px-2 pb-1">
					<span className="text-[10px] font-medium tracking-widest text-ink-500 uppercase">
						{sessions.length === 0 ? "No sessions" : "Projects"}
					</span>
					{sessions.length > 0 && (
						<button
							onClick={toggleAll}
							className="flex items-center gap-1 rounded px-1 py-0.5 text-[10px] text-ink-500 transition-colors hover:text-ink-200"
							title={allCollapsed ? "Expand all projects" : "Collapse all projects"}
						>
							<motion.span
								initial={false}
								animate={{ rotate: allCollapsed ? 180 : 0 }}
								transition={
									reduce ? { duration: 0 } : { duration: 0.28, ease: [0.16, 1, 0.3, 1] }
								}
								className="flex"
							>
								<IconChevronsDownLeft size={13} />
							</motion.span>
						</button>
					)}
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
								{/* Session count by default; on hover reveal new-session (+)
								    and delete-project (trash). The active session's project
								    can't be deleted, so its trash is disabled. */}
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
									<button
										onClick={(e) => {
											e.stopPropagation();
											setPending({
												kind: "project",
												name: project.name,
												target: project.cwd,
												count: project.sessions.length,
											});
										}}
										disabled={hasActive}
										className="hidden rounded p-0.5 text-ink-500 transition-colors hover:text-err-400 disabled:cursor-not-allowed disabled:text-ink-700 group-hover:block"
										title={
											hasActive
												? "Switch sessions before deleting the active project"
												: `Delete project ${project.name}`
										}
									>
										<IconTrash size={14} />
									</button>
								</span>
							</div>

							{/* Sessions under this project. Fold/unfold via a height + opacity
							    tween on a persistent element (the accordion pattern). Height is
							    a layout prop, but this fires on a discrete click, not per
							    keystroke, so the bounded reflow is fine and avoids the
							    mount/unmount flash AnimatePresence would add. The outer
							    motion.div is a naked overflow-hidden wrapper so the active
							    session accent marker (-left-[9px]) is never clipped; the
							    border-l/pl styling stays on the inner div. Collapsed also
							    marks the subtree inert so hidden rows stay out of tab order
							    and screen-reader output. */}
							<motion.div
								initial={false}
								animate={isCollapsed ? { height: 0, opacity: 0 } : { height: "auto", opacity: 1 }}
								transition={reduce ? { duration: 0 } : { duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
								aria-hidden={isCollapsed || undefined}
								{...(isCollapsed ? { inert: "" } : {})}
								className="overflow-hidden"
							>
								<div className="ml-3 mt-0.5 border-l border-ink-700/30 pl-2">
									{project.sessions.map((s) => {
										const active = s.path === activeId;
										return (
											<div
												key={s.path}
												role="button"
												tabIndex={0}
												onClick={() => onSelect(s.path)}
												onKeyDown={(e) => {
													if (e.key === "Enter") onSelect(s.path);
												}}
												className={`group relative mb-0.5 flex w-full cursor-pointer flex-col rounded-md px-2 py-1.5 text-left transition-colors ${active ? "bg-ink-700/70" : "hover:bg-ink-700/40 active:bg-ink-700/60"}`}
											>
												{/* Active marker: one shared bar springs between rows (layoutId,
												    transform-based) on switch — mirrors the session-tab-accent
												    pattern. Static under reduced motion. */}
												{active &&
													(reduce ? (
														<span className="absolute top-1/2 -left-[9px] h-4 w-[2px] -translate-y-1/2 rounded-full bg-accent-400" />
													) : (
														<motion.span
															layoutId="session-active-marker"
															className="absolute top-1/2 -left-[9px] h-4 w-[2px] -translate-y-1/2 rounded-full bg-accent-400"
															transition={{
																type: "spring",
																stiffness: 520,
																damping: 42,
															}}
														/>
													))}
												<div className="flex items-center justify-between gap-2">
													<span
														className={`truncate text-[12px] ${active ? "text-ink-100" : "text-ink-200"}`}
													>
														{s.name}
													</span>
													<span className="flex shrink-0 items-center">
														<span className="text-[10px] text-ink-500 group-hover:hidden">
															{formatTime(s.updatedAt)}
														</span>
														<button
															onClick={(e) => {
																e.stopPropagation();
																setPending({
																	kind: "session",
																	name: s.name,
																	target: s.path,
																	count: 1,
																});
															}}
															disabled={active}
															className="hidden rounded p-0.5 text-ink-500 transition-colors hover:text-err-400 disabled:cursor-not-allowed disabled:text-ink-700 group-hover:block"
															title={
																active
																	? "This is the active session"
																	: `Delete session ${s.name}`
															}
														>
															<IconTrash size={13} />
														</button>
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
											</div>
										);
									})}
								</div>
							</motion.div>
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

			{/* Delete confirmation — destructive, so it insists on an explicit
			    confirm (Section 4.5 destructive-state discipline). No backdrop-
			    the rail sits on solid ink, so a scrim over a dimmed rail reads the
			    same at zero repaint cost. */}
			<AnimatePresence>
				{pending && (
					<motion.div
						initial={reduce ? false : { opacity: 0 }}
						animate={{ opacity: 1 }}
						exit={reduce ? { opacity: 0 } : { opacity: 0 }}
						transition={{ duration: reduce ? 0 : 0.14 }}
						className="fixed inset-0 z-50 flex items-center justify-center bg-black/70"
						onClick={() => setPending(null)}
					>
						<motion.div
							initial={reduce ? false : { opacity: 0, y: 10, scale: 0.97 }}
							animate={{ opacity: 1, y: 0, scale: 1 }}
							exit={reduce ? { opacity: 0 } : { opacity: 0, y: 6, scale: 0.98 }}
							transition={
								reduce
									? { duration: 0 }
									: { type: "spring", stiffness: 480, damping: 38 }
							}
							className="w-[320px] rounded-xl border border-ink-700 bg-ink-900 p-5 shadow-[0_8px_32px_rgba(0,0,0,0.3)]"
							onClick={(e) => e.stopPropagation()}
						>
							<div className="mb-2 flex items-center gap-2 text-err-400">
								<IconTrash size={15} />
								<span className="text-[13px] font-medium text-ink-100">
									Delete {pending.kind === "project" ? "project" : "session"}?
								</span>
							</div>
							<p className="mb-1 text-[12px] leading-relaxed text-ink-300 break-words">
								“{pending.name}”
							</p>
							<p className="mb-4 text-[11px] leading-relaxed text-ink-500">
								{pending.count > 1
									? `This deletes all ${pending.count} sessions in this project. This action can't be undone.`
									: "This action can't be undone."}
							</p>
							<div className="flex justify-end gap-2">
								<button
									onClick={() => setPending(null)}
									className="rounded-md border border-ink-700 px-3 py-1.5 text-[12px] text-ink-300 transition-colors hover:bg-ink-700"
								>
									Cancel
								</button>
								<button
									onClick={() => {
										const p = pending;
										setPending(null);
										if (p.kind === "session") onDeleteSession(p.target);
										else onDeleteProject(p.target);
									}}
									className="rounded-md bg-err-500 px-3 py-1.5 text-[12px] font-medium text-ink-100 transition-colors hover:bg-err-400"
								>
									Delete
								</button>
							</div>
						</motion.div>
					</motion.div>
				)}
			</AnimatePresence>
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
