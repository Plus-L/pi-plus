import {
	IconRobot,
	IconCpu,
	IconBrain,
	IconActivity,
	IconGauge,
} from "@tabler/icons-react";
import type { EngineStatus } from "./StatusBar";

/**
 * Agents surface: real current-agent activity driven from engine state
 * (status, streaming, model, thinking level, context usage). The subagent
 * fleet is not exposed by the engine API, so that section degrades gracefully
 * to an empty-state hint instead of faking data.
 */

export interface AgentStatus {
	engineStatus: EngineStatus;
	running: boolean;
	model: string;
	thinkingLevel: string;
	contextPercent: number | null;
}

const STATUS_META: Record<
	EngineStatus,
	{ label: string; cls: string; dot: string }
> = {
	idle: { label: "Idle", cls: "text-ink-500", dot: "bg-ink-600" },
	connecting: {
		label: "Connecting",
		cls: "text-ink-400",
		dot: "bg-accent-500 animate-pulse",
	},
	connected: {
		label: "Connected",
		cls: "text-accent-300",
		dot: "bg-accent-500",
	},
	error: { label: "Error", cls: "text-err-400", dot: "bg-err-500" },
};

function Row({
	icon,
	label,
	value,
	sub,
}: {
	icon: React.JSX.Element;
	label: string;
	value: string;
	sub?: string;
}): React.JSX.Element {
	return (
		<div className="flex items-center gap-3 px-3 py-2.5">
			<span className="shrink-0 text-ink-600">{icon}</span>
			<div className="min-w-0 flex-1">
				<div className="text-[11px] text-ink-500">{label}</div>
				<div className="truncate text-[12px] text-ink-200">{value}</div>
				{sub ? (
					<div className="truncate text-[11px] text-ink-600">{sub}</div>
				) : null}
			</div>
		</div>
	);
}

export function AgentsSurface({
	status,
}: {
	status: AgentStatus;
}): React.JSX.Element {
	const meta = STATUS_META[status.engineStatus] ?? STATUS_META.idle;
	const streaming = status.engineStatus === "connected" && status.running;

	return (
		<div className="flex h-full min-h-0 flex-col overflow-y-auto">
			{/* Header status */}
			<div className="flex items-center gap-2 border-b border-ink-700/50 px-3 py-2">
				<span className={`h-2 w-2 rounded-full ${meta.dot}`} />
				<span className={`text-[12px] font-medium ${meta.cls}`}>
					{meta.label}
				</span>
				{streaming && (
					<span className="ml-auto flex items-center gap-1.5 text-[11px] text-accent-300">
						<IconActivity size={12} className="animate-pulse" />
						Streaming
					</span>
				)}
			</div>

			<div className="divide-y divide-ink-700/40">
				<Row
					icon={<IconRobot size={15} />}
					label="Agent"
					value={status.running ? "Working on your prompt" : "Idle"}
					sub={
						streaming ? "Streaming tokens from the model" : "Awaiting a prompt"
					}
				/>
				<Row
					icon={<IconCpu size={15} />}
					label="Model"
					value={status.model || "not selected"}
				/>
				<Row
					icon={<IconBrain size={15} />}
					label="Thinking level"
					value={status.thinkingLevel || "default"}
				/>
				<Row
					icon={<IconGauge size={15} />}
					label="Context usage"
					value={
						status.contextPercent == null
							? "—"
							: `${Math.round(status.contextPercent)}%`
					}
				/>
			</div>

			{/* Context usage bar */}
			<div className="px-3 py-2">
				<div className="h-1.5 overflow-hidden rounded-full bg-ink-800">
					<div
						className="h-full rounded-full bg-accent-500 transition-[width] duration-300"
						style={{
							width: `${Math.max(0, Math.min(100, status.contextPercent ?? 0))}%`,
						}}
					/>
				</div>
			</div>

			{/* Subagent fleet — not exposed by the engine; graceful empty state */}
			<div className="mt-2 flex flex-col items-center gap-2 border-t border-ink-700/50 p-6 text-center">
				<IconRobot size={22} className="text-ink-700" />
				<div className="text-[12px] text-ink-500">Subagent fleet</div>
				<div className="max-w-[260px] text-[11px] leading-relaxed text-ink-600">
					Per-worker subagent status isn't exposed by the engine API yet. This
					panel shows the primary agent's live activity instead.
				</div>
			</div>
		</div>
	);
}
