import {
	IconMinus,
	IconSquare,
	IconX,
	IconLayoutSidebarLeftCollapse,
	IconLayoutSidebarLeftExpand,
	IconLayoutSidebarRightCollapse,
	IconLayoutSidebarRightExpand,
} from "@tabler/icons-react";
import { OpenMenu } from "./OpenMenu";
import { GitActionsControl } from "./GitActionsControl";

interface Props {
	cwd: string;
	leftCollapsed: boolean;
	rightCollapsed: boolean;
	onToggleLeft: () => void;
	onToggleRight: () => void;
}

/**
 * Frameless-window title bar. One drag region across the top; a left cluster
 * for navigation and brand, and a grouped right toolbar for work controls.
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
			<div className="flex items-center gap-1 px-1.5 [-webkit-app-region:no-drag]">
				<button
					onClick={onToggleLeft}
					className="control-icon"
					title={leftCollapsed ? "Expand sidebar" : "Collapse sidebar"}
				>
					{leftCollapsed ? (
						<IconLayoutSidebarLeftExpand size={16} />
					) : (
						<IconLayoutSidebarLeftCollapse size={16} />
					)}
				</button>
				<div className="flex items-center gap-2 pl-1">
					<img src="/icon.svg" alt="" aria-hidden className="h-5 w-5 select-none" />
					<span className="text-[12px] font-medium tracking-tight text-ink-200">
						pi-plus
					</span>
				</div>
			</div>

			<div className="flex items-center px-1.5 [-webkit-app-region:no-drag]">
				<div className="flex items-center gap-2">
					<GitActionsControl />
					<OpenMenu cwd={cwd} />
					<button
						onClick={onToggleRight}
						className="control-icon"
						title={rightCollapsed ? "Expand panel" : "Collapse panel"}
					>
						{rightCollapsed ? (
							<IconLayoutSidebarRightExpand size={16} />
						) : (
							<IconLayoutSidebarRightCollapse size={16} />
						)}
					</button>
				</div>

				<div className="mx-2 h-4 w-px bg-ink-700/60" />

				<button
					onClick={() => window.pi?.minimizeWindow()}
					className="flex w-11 items-center justify-center self-stretch text-ink-500 transition-colors hover:bg-ink-700 hover:text-ink-200"
					title="Minimize"
				>
					<IconMinus size={16} />
				</button>
				<button
					onClick={() => window.pi?.toggleMaximizeWindow()}
					className="flex w-11 items-center justify-center self-stretch text-ink-500 transition-colors hover:bg-ink-700 hover:text-ink-200"
					title="Maximize"
				>
					<IconSquare size={13} />
				</button>
				<button
					onClick={() => window.pi?.closeWindow()}
					className="flex w-11 items-center justify-center self-stretch text-ink-500 transition-colors hover:bg-err-500 hover:text-ink-100"
					title="Close"
				>
					<IconX size={16} />
				</button>
			</div>
		</div>
	);
}
