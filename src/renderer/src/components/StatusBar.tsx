import { useState } from "react";
import {
	IconPlugConnected,
	IconLoader2,
	IconAlertTriangle,
	IconCheck,
	IconHelpCircle,
	IconChartBar,
	IconMinimize,
	IconDownload,
} from "@tabler/icons-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEscapeClose } from "./useEscapeClose";
import type { SessionStats } from "../env";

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
	/** Full session stats for the /session-style detail popup. */
	sessionStats?: SessionStats | null;
	onRetry: () => void;
	/** Manually compact context now (pi compact()). Undefined when unavailable. */
	onCompact?: () => void;
	/** False while a turn is running (compact would race it) or engine not ready. */
	canCompact?: boolean;
	/** Export the active session to a self-contained HTML file. */
	onExport?: () => void;
	/** Shortcut hints shown in the help popup, e.g. [{ keys: "⌘N", label: "New session" }]. */
	shortcuts: ShortcutHint[];
}

/**
 * Bottom status bar — hermes StatusbarControls pattern: 32px bar,
 * left cluster + right cluster, 12px muted text. Engine state + context bar,
 * plus a help button (hermes IconHelpCircle) that pops up every shortcut.
 *
 * The context cluster is clickable: it opens a Usage popup mirroring pi's
 * `/session` command (Claude Code `/stats`-style: messages, tool calls, token
 * breakdown, cost, context window).
 */
export function StatusBar({
	engineStatus,
	contextUsage,
	sessionStats,
	onRetry,
	onCompact,
	canCompact = false,
	onExport,
	shortcuts,
}: Props): React.JSX.Element {
	const over90 = contextUsage !== null && contextUsage > 90;
	// Tint the compact affordance once context pressure is real, so the user
	// notices the lever exactly when it starts to matter.
	const compactNudge = contextUsage !== null && contextUsage > 70;
	const [helpOpen, setHelpOpen] = useState(false);
	const [usageOpen, setUsageOpen] = useState(false);
	useEscapeClose(helpOpen || usageOpen, () => {
		setHelpOpen(false);
		setUsageOpen(false);
	});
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

				{/* Context usage — click opens the usage popup (single entry point) */}
				<button
					type="button"
					onClick={() => {
						setUsageOpen((v) => !v);
						setHelpOpen(false);
					}}
					className={`flex items-center gap-1.5 rounded-[6px] px-1.5 transition-colors hover:bg-ink-800 ${
						usageOpen ? "bg-ink-800 text-accent-400" : "text-ink-500"
					}`}
					title="Session usage — click for details"
					aria-label="Session usage"
					aria-expanded={usageOpen}
				>
					<IconChartBar size={13} className={usageOpen ? "" : "text-ink-600"} />
					<div className="h-[5px] w-16 overflow-hidden rounded-full bg-ink-700">
						<div
							className={`h-full rounded-full transition-[width] duration-500 ease-out ${over90 ? "bg-err-500/80" : "bg-accent-500/80"}`}
							style={{
								width: `${Math.min(100, Math.max(0, contextUsage ?? 0))}%`,
							}}
						/>
					</div>
					<span className={`font-mono ${over90 ? "text-err-400" : ""}`}>
						{contextUsage !== null ? `${Math.round(contextUsage)}%` : "–"}
					</span>
				</button>

				{/* Manual compaction — summarize history to free context. Tints to
				    the accent once usage passes 70% so the lever is noticed exactly
				    when it starts to matter. Disabled mid-turn to avoid racing pi.
				    On success the in-thread "Compacting context" activity chip lights. */}
				{onCompact && (
					<button
						type="button"
						onClick={onCompact}
						disabled={!canCompact}
						className={`flex items-center gap-1 rounded-[6px] px-1.5 transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
							canCompact
								? compactNudge
									? "text-accent-400 hover:bg-ink-800"
									: "text-ink-500 hover:bg-ink-800 hover:text-ink-200"
								: "text-ink-500"
						}`}
						title="Compact context now — summarize the history to free space"
						aria-label="Compact context"
					>
						<IconMinimize size={12} />
						<span className="hidden md:inline">Compact</span>
					</button>
				)}

				<AnimatePresence>
					{usageOpen && (
						<UsagePopup
							stats={sessionStats ?? null}
							contextPercent={contextUsage}
							reduce={reduce}
							onExport={onExport}
						/>
					)}
				</AnimatePresence>
			</div>

			{/* Right cluster: help button + popups */}
			<div className="relative flex min-w-0 items-stretch gap-0.5">
				<button
					type="button"
					onClick={() => {
						setHelpOpen((v) => !v);
						setUsageOpen(false);
					}}
					className={`flex items-center px-1.5 transition-colors hover:text-ink-200 ${
						helpOpen ? "text-accent-400" : "text-ink-500"
					}`}
					title="Keyboard shortcuts"
					aria-label="Keyboard shortcuts"
				>
					<IconHelpCircle size={14} />
				</button>

				<AnimatePresence>
					{(helpOpen || usageOpen) && (
						<div
							className="fixed inset-0 z-40"
							onClick={() => {
								setHelpOpen(false);
								setUsageOpen(false);
							}}
						/>
					)}
					{helpOpen && (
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
					)}
				</AnimatePresence>
			</div>
		</footer>
	);
}

/** Format token counts as compact K/M for display. */
function fmtTokens(n: number | null | undefined): string {
	if (n == null) return "–";
	if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
	if (n >= 1000) return `${(n / 1000).toFixed(1)}k`;
	return String(n);
}

/** A single stat tile: label + big value. */
function Stat({
	label,
	value,
	sub,
}: {
	label: string;
	value: string;
	sub?: string;
}): React.JSX.Element {
	return (
		<div className="rounded-[8px] border border-ink-700/60 bg-ink-850/60 px-2.5 py-2">
			<div className="text-[10px] uppercase tracking-[0.1em] text-ink-400">
				{label}
			</div>
			<div className="mt-0.5 font-mono text-[14px] text-ink-100 tabular-nums">
				{value}
			</div>
			{sub ? (
				<div className="mt-0.5 font-mono text-[10px] text-ink-400">{sub}</div>
			) : null}
		</div>
	);
}

/**
 * Usage popup — mirrors pi's `/session` command. Live refreshes while open
 * (parent re-fetches stats on engine events; the percent bar animates).
 */
function UsagePopup({
	stats,
	contextPercent,
	reduce,
	onExport,
}: {
	stats: SessionStats | null;
	contextPercent: number | null;
	reduce: boolean | null;
	onExport?: () => void;
}): React.JSX.Element {
	const tokens = stats?.tokens;
	const ctx = stats?.contextUsage;
	const haveTokens = !!tokens && (tokens.total > 0 || tokens.input > 0);
	const cacheHit =
		tokens && tokens.cacheRead + tokens.input > 0
			? (tokens.cacheRead / (tokens.cacheRead + tokens.input)) * 100
			: null;

	return (
		<motion.div
			initial={reduce ? false : { opacity: 0, y: 6, scale: 0.98 }}
			animate={{ opacity: 1, y: 0, scale: 1 }}
			exit={reduce ? { opacity: 0 } : { opacity: 0, y: 4, scale: 0.99 }}
			transition={
				reduce
					? { duration: 0 }
					: { type: "spring", stiffness: 480, damping: 36, mass: 0.8 }
			}
			style={{ transformOrigin: "0% 100%" }}
			className="absolute left-0 bottom-full mb-2 z-50 w-[320px] rounded-[12px] border border-ink-700 bg-ink-900 p-2.5 shadow-[0_18px_44px_-18px_rgba(0,0,0,0.8),0_1px_0_rgba(255,255,255,0.04)_inset]"
			onClick={(e) => e.stopPropagation()}
		>
			{/* Header */}
			<div className="flex items-baseline justify-between px-1 pb-2">
				<span className="text-[11px] font-medium uppercase tracking-[0.12em] text-ink-300">
					Session usage
				</span>
				{stats?.sessionId ? (
					<span className="font-mono text-[10px] text-ink-500">
						{stats.sessionId.slice(0, 8)}
					</span>
				) : null}
			</div>

			{/* Context window — the headline number, mirrors the bar in the footer */}
			<div className="mb-2 rounded-[8px] border border-ink-700/60 bg-ink-850/60 px-2.5 py-2.5">
				<div className="flex items-baseline justify-between">
					<span className="text-[10px] uppercase tracking-[0.1em] text-ink-400">
						Context window
					</span>
					<span
						className={`font-mono text-[12px] ${
							(contextPercent ?? 0) > 90
								? "text-err-400"
								: (contextPercent ?? 0) > 70
									? "text-warn-400"
									: "text-ink-300"
						}`}
					>
						{contextPercent !== null ? `${Math.round(contextPercent)}%` : "–"}
					</span>
				</div>
				<div className="mt-2 h-[6px] overflow-hidden rounded-full bg-ink-700">
					<div
						className={`h-full rounded-full transition-[width] duration-500 ease-out ${
							(contextPercent ?? 0) > 90 ? "bg-err-500/80" : "bg-accent-500/80"
						}`}
						style={{
							width: `${Math.min(100, Math.max(0, contextPercent ?? 0))}%`,
						}}
					/>
				</div>
				<div className="mt-1.5 flex justify-between font-mono text-[10px] text-ink-400">
					<span>{ctx?.tokens != null ? fmtTokens(ctx.tokens) : "–"} used</span>
					<span>{fmtTokens(ctx?.contextWindow)} window</span>
				</div>
			</div>

			{/* Token breakdown grid */}
			{haveTokens ? (
				<div className="mb-2 grid grid-cols-2 gap-1.5">
					<Stat
						label="Input"
						value={fmtTokens(tokens!.input)}
						sub={`${(tokens!.input / 1000).toFixed(1)}k prompt`}
					/>
					<Stat
						label="Output"
						value={fmtTokens(tokens!.output)}
						sub={`${(tokens!.output / 1000).toFixed(1)}k gen`}
					/>
					<Stat
						label="Cache read"
						value={fmtTokens(tokens!.cacheRead)}
						sub={cacheHit != null ? `${cacheHit.toFixed(0)}% hit` : undefined}
					/>
					<Stat label="Cache write" value={fmtTokens(tokens!.cacheWrite)} />
				</div>
			) : (
				<div className="mb-2 rounded-[8px] border border-ink-700/40 bg-ink-850/40 px-2.5 py-3 text-center text-[11px] text-ink-400">
					No token data yet for this session
				</div>
			)}

			{/* Activity + cost row */}
			<div className="mb-1 grid grid-cols-2 gap-1.5">
				<Stat
					label="Messages"
					value={String(stats?.totalMessages ?? 0)}
					sub={`${stats?.userMessages ?? 0} in · ${stats?.assistantMessages ?? 0} out`}
				/>
				<Stat
					label="Tool calls"
					value={String(stats?.toolCalls ?? 0)}
					sub={
						stats?.toolResults != null
							? `${stats.toolResults} results`
							: undefined
					}
				/>
			</div>

			{/* Cost footer */}
			{(stats?.cost ?? 0) > 0 ? (
				<div className="mt-1 flex items-center justify-between rounded-[8px] border border-ink-700/60 bg-ink-850/60 px-2.5 py-2">
					<span className="text-[10px] uppercase tracking-[0.1em] text-ink-400">
						Session cost
					</span>
					<span className="font-mono text-[13px] text-accent-300 tabular-nums">
						${(stats?.cost ?? 0).toFixed(3)}
					</span>
				</div>
			) : null}

			{/* Export to HTML — a self-contained shareable artifact. Native save
			    dialog opens in main; surfaced here as the session-level action. */}
			{onExport && (
				<button
					type="button"
					onClick={onExport}
					className="mt-1.5 flex w-full items-center justify-center gap-1.5 rounded-[8px] border border-ink-700 bg-ink-850 px-2.5 py-2 text-[12px] text-ink-200 transition-colors hover:border-ink-600 hover:bg-ink-800 active:scale-[0.99]"
					title="Export this session to a self-contained HTML file"
				>
					<IconDownload size={13} className="shrink-0 text-ink-400" />
					Export session as HTML
				</button>
			)}
		</motion.div>
	);
}
