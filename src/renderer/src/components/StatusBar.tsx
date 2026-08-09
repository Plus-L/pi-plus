import { useState } from "react";
import {
	IconPlugConnected,
	IconLoader2,
	IconAlertTriangle,
	IconCheck,
	IconHelpCircle,
} from "@tabler/icons-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEscapeClose } from "./useEscapeClose";

export type EngineStatus = "idle" | "connecting" | "connected" | "error";

/** One row in the keyboard-shortcut help popup. */
export interface ShortcutHint {
	keys: string;
	label: string;
}

interface Props {
	engineStatus: EngineStatus;
	/** Context usage percent from getSessionStats(), or null when unavailable. */
	contextUsage: number | null;
	onRetry: () => void;
	/** Shortcut hints shown in the help popup, e.g. [{ keys: "⌘N", label: "New session" }]. */
	shortcuts: ShortcutHint[];
}

/**
 * Bottom status bar — hermes StatusbarControls pattern: 32px bar,
 * left cluster + right cluster, 12px muted text. Engine state + context bar,
 * plus a help button (hermes IconHelpCircle) that pops up every shortcut.
 */
export function StatusBar({
	engineStatus,
	contextUsage,
	onRetry,
	shortcuts,
}: Props): React.JSX.Element {
	const over90 = contextUsage !== null && contextUsage > 90;
	const [helpOpen, setHelpOpen] = useState(false);
	useEscapeClose(helpOpen, () => setHelpOpen(false));
	const reduce = useReducedMotion();

	return (
		<footer className="relative flex h-8 shrink-0 items-stretch justify-between gap-2 border-t border-ink-700/50 bg-ink-900 px-1.5 text-[12px] text-ink-500 select-none">
			{/* Left cluster */}
			<div className="flex min-w-0 items-stretch gap-0.5">
				{/* Engine state */}
				{engineStatus === "error" ? (
					<button
						onClick={onRetry}
						className="flex items-center gap-1 px-1.5 text-err-400 hover:text-err-300"
						title="Engine failed — click to retry"
					>
						<IconAlertTriangle size={13} />
						<span className="hidden sm:inline">engine error</span>
						<span className="font-mono text-[11px]">retry</span>
					</button>
				) : engineStatus === "connecting" ? (
					<div className="flex items-center gap-1 px-1.5 text-info-400">
						<IconLoader2 size={13} className="animate-spin" />
						<span className="hidden sm:inline">engine connecting</span>
					</div>
				) : (
					<div className="flex items-center gap-1 px-1.5 text-ink-500">
						<IconPlugConnected
							size={13}
							className={engineStatus === "connected" ? "text-accent-400" : ""}
						/>
						<span className="hidden sm:inline">engine</span>
						<IconCheck
							size={12}
							className={
								engineStatus === "connected"
									? "text-accent-400"
									: "text-ink-600"
							}
						/>
					</div>
				)}

				{/* Context usage bar */}
				<div className="flex items-center gap-1.5 px-1.5">
					<span className="hidden text-ink-600 md:inline">context</span>
				<div className="h-[5px] w-16 overflow-hidden rounded-full bg-ink-700">
					<div
						className={`h-full rounded-full transition-[width] duration-500 ease-out ${over90 ? "bg-err-500/80" : "bg-accent-500/80"}`}
						style={{
							width: `${Math.min(100, Math.max(0, contextUsage ?? 0))}%`,
						}}
					/>
				</div>
					<span
						className={`font-mono ${over90 ? "text-err-400" : "text-ink-500"}`}
					>
						{contextUsage !== null ? `${Math.round(contextUsage)}%` : "–"}
					</span>
				</div>
			</div>

			{/* Right cluster: help button + shortcut popup */}
			<div className="relative flex min-w-0 items-stretch gap-0.5">
				<button
					type="button"
					onClick={() => setHelpOpen((v) => !v)}
					className={`flex items-center px-1.5 transition-colors hover:text-ink-200 ${
						helpOpen ? "text-accent-400" : "text-ink-500"
					}`}
					title="Keyboard shortcuts"
					aria-label="Keyboard shortcuts"
				>
					<IconHelpCircle size={14} />
				</button>

			<AnimatePresence>
				{helpOpen && (
					<>
						{/* Invisible click-outside catcher */}
						<div
							className="fixed inset-0 z-40"
							onClick={() => setHelpOpen(false)}
						/>
						<motion.div
							initial={reduce ? false : { opacity: 0, y: 6, scale: 0.98 }}
							animate={{ opacity: 1, y: 0, scale: 1 }}
							exit={reduce ? { opacity: 0 } : { opacity: 0, y: 4, scale: 0.99 }}
							transition={
								reduce
									? { duration: 0 }
									: { type: "spring", stiffness: 480, damping: 36, mass: 0.8 }
							}
							style={{ transformOrigin: "100% 100%" }}
							className="absolute right-0 bottom-full mb-2 z-50 max-h-[70vh] w-72 overflow-y-auto rounded-[12px] border border-ink-700 bg-ink-900 p-1.5 shadow-[0_18px_44px_-18px_rgba(0,0,0,0.8),0_1px_0_rgba(255,255,255,0.04)_inset]"
							onClick={(e) => e.stopPropagation()}
						>
							<p className="px-2.5 pt-1 pb-0.5 text-[10px] font-medium uppercase tracking-[0.12em] text-ink-500">
								Keyboard shortcuts
							</p>
							{shortcuts.map((s) => (
								<div
									key={s.keys}
									className="flex min-w-0 items-baseline gap-2.5 rounded-[8px] px-2.5 py-1.5"
								>
									<span className="shrink-0 font-mono text-[11px] text-ink-300">
										{s.keys}
									</span>
									<span className="min-w-0 truncate text-[11px] text-ink-500">
										{s.label}
									</span>
								</div>
							))}
						</motion.div>
					</>
				)}
			</AnimatePresence>
			</div>
		</footer>
	);
}
