import { memo, useEffect, useRef, useState } from "react";
import { IconPlus, IconX } from "@tabler/icons-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";

export interface SessionTabItem {
	id: string;
	title: string;
	/** True when this tab is bound to a real session (renameable via RPC). */
	hasSession?: boolean;
}

export type CloseBatchMode = "others" | "right" | "all";

interface Props {
	tabs: SessionTabItem[];
	activeId: string | null;
	onActivate: (id: string) => void;
	onClose: (id: string) => void;
	/** Tab-strip context-menu batch close (close others / right / all). */
	onCloseBatch: (mode: CloseBatchMode, keepId: string) => void;
	/** Rename the tab's bound session (pi setSessionName). Called on commit. */
	onRename?: (id: string, name: string) => void;
	onNew: () => void;
}

/** Cap a title to 10 chars + ellipsis. */
function truncate10(s: string): string {
	return s.length > 10 ? `${s.slice(0, 10)}…` : s;
}

/**
 * Center conversation tab strip — one tab per open session. Calm product UI
 * per design-taste-frontend: hairline borders, single accent for the active
 * tab, tiny controls. Mirrors the right-panel tab language.
 */
export function SessionTabs({
	tabs,
	activeId,
	onActivate,
	onClose,
	onCloseBatch,
	onRename,
	onNew,
}: Props): React.JSX.Element {
	const reduce = useReducedMotion();
	const [menu, setMenu] = useState<{ x: number; y: number; id: string } | null>(
		null,
	);
	const menuRef = useRef<HTMLDivElement>(null);
	// Inline rename: editingId holds the tab being renamed; draft is local so
	// each keystroke re-renders only this tab strip.
	const [editingId, setEditingId] = useState<string | null>(null);
	const [renameDraft, setRenameDraft] = useState("");
	const renameInputRef = useRef<HTMLInputElement>(null);

	// Close the context menu on outside click / Escape. Registered only while
	// open to avoid a permanent global listener.
	useEffect(() => {
		if (!menu) return;
		const onDown = (e: MouseEvent): void => {
			if (menuRef.current && !menuRef.current.contains(e.target as Node))
				setMenu(null);
		};
		const onKey = (e: KeyboardEvent): void => {
			if (e.key === "Escape") setMenu(null);
		};
		window.addEventListener("mousedown", onDown);
		window.addEventListener("keydown", onKey);
		return () => {
			window.removeEventListener("mousedown", onDown);
			window.removeEventListener("keydown", onKey);
		};
	}, [menu]);

	const MENU_ITEMS: ReadonlyArray<{ mode: CloseBatchMode; label: string }> = [
		{ mode: "others", label: "Close others" },
		{ mode: "right", label: "Close tabs to the right" },
		{ mode: "all", label: "Close all tabs" },
	];

	// Focus the rename input once when it mounts (Enter commits, Esc cancels).
	useEffect(() => {
		if (editingId) renameInputRef.current?.focus();
	}, [editingId]);

	function beginRename(tab: SessionTabItem): void {
		if (!onRename || !tab.hasSession) return;
		setEditingId(tab.id);
		setRenameDraft(tab.title);
		setMenu(null);
	}

	function commitRename(): void {
		if (editingId) {
			const name = renameDraft.trim();
			if (name && onRename) onRename(editingId, name);
		}
		setEditingId(null);
	}

	return (
		<div className="flex shrink-0 items-center overflow-x-auto border-b border-ink-700/50 bg-ink-900 px-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
			{tabs.map((t) => (
				<div
					key={t.id}
					onClick={() => onActivate(t.id)}
					onContextMenu={(e) => {
						e.preventDefault();
						setMenu({ x: e.clientX, y: e.clientY, id: t.id });
					}}
					className={`group relative flex shrink-0 cursor-pointer items-center gap-1.5 border-r border-ink-700/40 py-1.5 pl-3 pr-2 text-[11px] transition-colors ${
						t.id === activeId
							? "bg-ink-950 text-ink-100"
							: "text-ink-500 hover:bg-ink-800 hover:text-ink-300"
					}`}
				>
					{/* Active accent: one shared bar slides between tabs (layout
					    animation = transform-based, cheap). Static under reduced motion. */}
					{t.id === activeId &&
						(reduce ? (
							<span className="absolute inset-x-0 top-0 h-[2px] bg-accent-400" />
						) : (
							<motion.span
								layoutId="session-tab-accent"
								className="absolute inset-x-0 top-0 h-[2px] bg-accent-400"
								transition={{
									type: "spring",
									stiffness: 520,
									damping: 42,
								}}
							/>
						))}
					<span className="truncate">{truncate10(t.title)}</span>
					{/* Inline rename input — replaces the title while editing this tab.
					    Keyed per-tab draft; Enter commits, Esc cancels, blur commits. */}
					{editingId === t.id && (
						<input
							ref={renameInputRef}
							value={renameDraft}
							onChange={(e) => setRenameDraft(e.target.value)}
							onClick={(e) => e.stopPropagation()}
							onKeyDown={(e) => {
								e.stopPropagation();
								if (e.key === "Enter") commitRename();
								else if (e.key === "Escape") setEditingId(null);
							}}
							onBlur={commitRename}
							className="w-28 rounded border border-ink-600 bg-ink-850 px-1 py-0 text-[11px] text-ink-100 outline-none focus:border-accent-500"
							aria-label="Session name"
						/>
					)}
					<button
						onClick={(e) => {
							e.stopPropagation();
							onClose(t.id);
						}}
						className="rounded p-0.5 text-ink-600 opacity-0 transition-opacity group-hover:opacity-100 hover:text-ink-300"
						title="Close tab"
					>
						<IconX size={11} />
					</button>
				</div>
			))}
			<button
				onClick={onNew}
				className="flex shrink-0 items-center gap-1 px-2.5 py-1.5 text-[11px] text-ink-500 transition-colors hover:text-ink-300"
				title="New session tab"
			>
				<IconPlus size={12} />
			</button>

			{/* Right-click context menu: close others / right / all. Fixed-position
			    so it escapes the overflow-x-auto strip. Animate only opacity. */}
			<AnimatePresence>
				{menu && (
					<motion.div
						ref={menuRef}
						initial={reduce ? false : { opacity: 0 }}
						animate={{ opacity: 1 }}
						exit={reduce ? { opacity: 0 } : { opacity: 0 }}
						transition={{ duration: 0.12 }}
						style={{ left: menu.x, top: menu.y }}
						className="fixed z-50 min-w-[160px] overflow-hidden rounded-lg border border-ink-700 bg-ink-900 py-1 text-[12px] shadow-lg shadow-ink-950/50"
							onClick={(e) => e.stopPropagation()}
						>
							{/* Rename — only for tabs bound to a real session (pi
							    setSessionName operates on the active client session). */}
							{onRename && (
								<button
									onClick={() => {
										const tab = tabs.find((tt) => tt.id === menu.id);
										if (tab) beginRename(tab);
									}}
									disabled={
										!tabs.find((tt) => tt.id === menu.id)?.hasSession
									}
									className="block w-full px-3 py-1.5 text-left text-ink-300 transition-colors hover:bg-ink-800 hover:text-ink-100 disabled:cursor-not-allowed disabled:text-ink-600"
								>
									Rename session
								</button>
							)}
							{MENU_ITEMS.map((item) => (
							<button
								key={item.mode}
								onClick={() => {
									onCloseBatch(item.mode, menu.id);
									setMenu(null);
								}}
								className="block w-full px-3 py-1.5 text-left text-ink-300 transition-colors hover:bg-ink-800 hover:text-ink-100"
							>
								{item.label}
							</button>
						))}
					</motion.div>
				)}
			</AnimatePresence>
		</div>
	);
}

// Skip re-render during streaming unless the visible tab strip changed. The
// `tabs` array is rebuilt each App render, so compare by id/title content.
function tabsEqual(prev: Props, next: Props): boolean {
	if (prev.activeId !== next.activeId) return false;
	const a = prev.tabs;
	const b = next.tabs;
	if (a.length !== b.length) return false;
	for (let i = 0; i < a.length; i++) {
		if (a[i].id !== b[i].id || a[i].title !== b[i].title) return false;
	}
	return true;
}

export const SessionTabsMemo = memo(SessionTabs, tabsEqual);
