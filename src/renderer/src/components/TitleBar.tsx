import {
	IconMinus,
	IconSquare,
	IconX,
	IconLayoutSidebarLeftCollapse,
	IconLayoutSidebarLeftExpand,
	IconLayoutSidebarRightCollapse,
	IconLayoutSidebarRightExpand,
	IconGitBranch,
	IconChevronDown,
} from "@tabler/icons-react";
import { OpenMenu } from "./OpenMenu";

interface Props {
	cwd: string;
	leftCollapsed: boolean;
	rightCollapsed: boolean;
	onToggleLeft: () => void;
	onToggleRight: () => void;
}

/**
 * Frameless-window title bar (design-taste-frontend: calm product UI).
 * One drag region across the top; a single left cluster (sidebar toggles +
 * brand) and a single right cluster (git / open / panel toggle + window
 * controls). Interactive buttons are no-drag so clicks reach IPC.
 */
export function TitleBar({
	cwd,
	leftCollapsed,
	rightCollapsed,
	onToggleLeft,
	onToggleRight,
}: Props): React.JSX.Element {
	return (
		<div className="flex h-9 shrink-0 select-none items-stretch justify-between border-b border-ink-700/50 bg-ink-900 [-webkit-app-region:drag]">
			{/* Left cluster: sidebar toggle + brand */}
			<div className="flex items-center gap-1 px-1.5 [-webkit-app-region:no-drag]">
				<button
					onClick={onToggleLeft}
					className="flex h-7 w-7 items-center justify-center rounded-md text-ink-500 transition-colors hover:bg-ink-700 hover:text-ink-200"
					title={leftCollapsed ? "Expand sidebar" : "Collapse sidebar"}
				>
					{leftCollapsed ? (
						<IconLayoutSidebarLeftExpand size={15} />
					) : (
						<IconLayoutSidebarLeftCollapse size={15} />
					)}
				</button>
				<div className="flex items-center gap-2 pl-1">
					<div className="flex h-5 w-5 items-center justify-center rounded-[6px] bg-ink-100 text-[12px] leading-none text-ink-900">
						π
					</div>
					<span className="text-[12px] font-medium tracking-tight text-ink-200">
						pi-plus
					</span>
				</div>
			</div>

			{/* Right cluster: git / open / panel toggle + window controls */}
			<div className="flex items-center gap-0.5 [-webkit-app-region:no-drag]">
				<button
					className="flex h-7 items-center gap-1 rounded-md px-2 text-[11px] font-mono text-ink-500 transition-colors hover:bg-ink-700 hover:text-ink-200"
					title="Git actions"
				>
					<IconGitBranch size={13} />
					<span className="hidden sm:inline">main</span>
					<IconChevronDown size={11} className="text-ink-600" />
				</button>
				<OpenMenu cwd={cwd} />
				<button
					onClick={onToggleRight}
					className="flex h-7 w-7 items-center justify-center rounded-md text-ink-500 transition-colors hover:bg-ink-700 hover:text-ink-200"
					title={rightCollapsed ? "Expand panel" : "Collapse panel"}
				>
					{rightCollapsed ? (
						<IconLayoutSidebarRightExpand size={15} />
					) : (
						<IconLayoutSidebarRightCollapse size={15} />
					)}
				</button>

				<div className="mx-1 h-4 w-px bg-ink-700/60" />

				<button
					onClick={() => window.pi?.minimizeWindow()}
					className="flex w-11 items-center justify-center text-ink-500 transition-colors hover:bg-ink-700 hover:text-ink-200"
					title="Minimize"
				>
					<IconMinus size={14} />
				</button>
				<button
					onClick={() => window.pi?.toggleMaximizeWindow()}
					className="flex w-11 items-center justify-center text-ink-500 transition-colors hover:bg-ink-700 hover:text-ink-200"
					title="Maximize"
				>
					<IconSquare size={12} />
				</button>
				<button
					onClick={() => window.pi?.closeWindow()}
					className="flex w-11 items-center justify-center text-ink-500 transition-colors hover:bg-err-500 hover:text-ink-100"
					title="Close"
				>
					<IconX size={14} />
				</button>
			</div>
		</div>
	);
}
