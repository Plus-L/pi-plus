import {
	Minus,
	Square,
	X,
	PanelLeftClose,
	PanelLeftOpen,
	PanelRightClose,
	PanelRightOpen,
} from "lucide-react";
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
					className="flex h-7 w-7 items-center justify-center rounded-md text-ink-500 transition-all duration-150 hover:bg-ink-700 hover:text-ink-200 active:scale-95"
					title={leftCollapsed ? "Expand sidebar" : "Collapse sidebar"}
				>
					{leftCollapsed ? (
						<PanelLeftOpen size={15} />
					) : (
						<PanelLeftClose size={15} />
					)}
				</button>
				<div className="flex items-center gap-2 pl-1">
					<img
						src="/icon.svg"
						alt=""
						aria-hidden
						className="h-5 w-5 select-none"
					/>
					<span className="text-[12px] font-medium tracking-tight text-ink-200">
						pi-plus
					</span>
				</div>
			</div>

			{/* Right cluster: git / open / panel toggle + window controls */}
			<div className="flex items-center gap-0.5 [-webkit-app-region:no-drag]">
				<GitActionsControl />
				<OpenMenu cwd={cwd} />
				<button
					onClick={onToggleRight}
					className="flex h-7 w-7 items-center justify-center rounded-md text-ink-500 transition-all duration-150 hover:bg-ink-700 hover:text-ink-200 active:scale-95"
					title={rightCollapsed ? "Expand panel" : "Collapse panel"}
				>
					{rightCollapsed ? (
						<PanelRightOpen size={15} />
					) : (
						<PanelRightClose size={15} />
					)}
				</button>

				<div className="mx-1 h-4 w-px bg-ink-700/60" />

				<button
					onClick={() => window.pi?.minimizeWindow()}
					className="flex w-11 items-center justify-center self-stretch text-ink-500 transition-colors hover:bg-ink-700 hover:text-ink-200"
					title="Minimize"
				>
					<Minus size={14} />
				</button>
				<button
					onClick={() => window.pi?.toggleMaximizeWindow()}
					className="flex w-11 items-center justify-center self-stretch text-ink-500 transition-colors hover:bg-ink-700 hover:text-ink-200"
					title="Maximize"
				>
					<Square size={12} />
				</button>
				<button
					onClick={() => window.pi?.closeWindow()}
					className="flex w-11 items-center justify-center self-stretch text-ink-500 transition-colors hover:bg-err-500 hover:text-ink-100"
					title="Close"
				>
					<X size={14} />
				</button>
			</div>
		</div>
	);
}
