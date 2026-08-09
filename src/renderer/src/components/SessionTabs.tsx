import { memo } from "react";
import { IconPlus, IconX } from "@tabler/icons-react";
import { motion, useReducedMotion } from "motion/react";

export interface SessionTabItem {
	id: string;
	title: string;
}

interface Props {
	tabs: SessionTabItem[];
	activeId: string | null;
	onActivate: (id: string) => void;
	onClose: (id: string) => void;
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
	onNew,
}: Props): React.JSX.Element {
	const reduce = useReducedMotion();
	return (
		<div className="flex shrink-0 items-center border-b border-ink-700/50 bg-ink-900 px-1">
			{tabs.map((t) => (
				<div
					key={t.id}
					onClick={() => onActivate(t.id)}
					className={`group relative flex cursor-pointer items-center gap-1.5 border-r border-ink-700/40 py-1.5 pl-3 pr-2 text-[11px] transition-colors ${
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
				className="flex items-center gap-1 px-2.5 py-1.5 text-[11px] text-ink-500 transition-colors hover:text-ink-300"
				title="New session tab"
			>
				<IconPlus size={12} />
			</button>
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
