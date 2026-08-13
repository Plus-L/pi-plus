import { memo, useState } from "react";
import {
	IconChevronRight,
	IconFileText,
	IconTerminal2,
	IconSearch,
	IconPencil,
	IconCheck,
	IconX,
	IconLoader2,
} from "@tabler/icons-react";
import { motion, AnimatePresence, useReducedMotion } from "motion/react";
import { EASE_OUT } from "../motionTokens";
import type { UiBlock } from "../transcript";

type ToolBlock = Extract<UiBlock, { kind: "tool" }>;

/* Tool-type icons stay neutral; color is reserved for STATUS only
   (running = blue, done = accent, error = red). */
const TOOL_ICON: Record<string, React.JSX.Element> = {
	read: <IconFileText size={13} />,
	write: <IconPencil size={13} />,
	edit: <IconPencil size={13} />,
	bash: <IconTerminal2 size={13} />,
	grep: <IconSearch size={13} />,
	pwsh: <IconTerminal2 size={13} />,
	ls: <IconFileText size={13} />,
	find: <IconSearch size={13} />,
};

const FALLBACK_ICON = <IconTerminal2 size={13} />;

function StatusGlyph({
	status,
}: {
	status: ToolBlock["status"];
}): React.JSX.Element {
	if (status === "running")
		return <IconLoader2 size={12} className="animate-spin text-info-400" />;
	if (status === "error") return <IconX size={12} className="text-err-400" />;
	return <IconCheck size={12} className="text-accent-400" />;
}

/** Extract human text from a tool result (pi returns {content:[{type:"text",text}]}). */
function resultText(value: unknown): string {
	if (typeof value === "string") return value;
	if (Array.isArray(value)) {
		return value
			.filter((b) => b && typeof b === "object" && "text" in b)
			.map((b) => String((b as { text: unknown }).text))
			.join("\n");
	}
	if (value && typeof value === "object") {
		const content = (value as { content?: unknown }).content;
		if (content !== undefined) return resultText(content);
	}
	return "";
}

/** Compact one-line summary of tool args (file paths, commands, diffs). */
function argsSummary(args: unknown): { text: string; path?: string } {
	if (typeof args === "string") return { text: args };
	if (!args || typeof args !== "object") return { text: "" };
	const a = args as Record<string, unknown>;
	const path = a.path ?? a.file ?? a.filename ?? a.source;
	const command = a.command ?? a.cmd;
	if (typeof path === "string") return { text: path, path };
	if (typeof command === "string") return { text: command };
	if (typeof a.content === "string")
		return {
			text: `${a.content.slice(0, 120)}${a.content.length > 120 ? "…" : ""}`,
		};
	return { text: JSON.stringify(args) };
}

interface Props {
	tool: ToolBlock;
	onOpenDiff: (path: string) => void;
}

/**
 * Collapsible tool-call card. Collapsed: one-line summary (name + args).
 * Expanded: full output. Quiet hairline row; status color is the only hue.
 */
export function ToolCard({ tool, onOpenDiff }: Props): React.JSX.Element {
	const [open, setOpen] = useState(false);
	const reduce = useReducedMotion();
	const icon = TOOL_ICON[tool.toolName] ?? FALLBACK_ICON;
	const summary =
		tool.args !== undefined ? argsSummary(tool.args) : { text: "" };
	const output = tool.output !== undefined ? resultText(tool.output) : "";
	const showOutput = !tool.status.includes("running") && output !== "";
	// Status rail: a permanent 2px left edge that takes the status colour
	// (info while running, err on failure, neutral when done) so state reads
	// through structure, not just the 12px status glyph. The colour animates
	// when a tool settles (transition-colors on the container below).
	const statusEdge =
		tool.status === "running"
			? "border-l-info-400/70"
			: tool.status === "error"
				? "border-l-err-500/70"
				: "";

	return (
		<div
			className={`mb-1.5 max-w-[85%] overflow-hidden rounded-lg border border-l-2 border-ink-700/60 bg-ink-900/50 transition-colors ${statusEdge}`}
		>
			<button
				onClick={() => setOpen((v) => !v)}
				className="group flex w-full items-center gap-2 px-3 py-1.5 text-left transition-colors hover:bg-ink-800/40"
			>
				<span className="shrink-0 text-ink-500">{icon}</span>
				<span className="font-mono text-[12px] text-ink-300">
					{tool.toolName}
				</span>
				<span
					className={`truncate font-mono text-[11px] ${summary.path ? "cursor-pointer text-accent-400 hover:underline" : "text-ink-500"}`}
					title={summary.text}
					onClick={(e) => {
						e.stopPropagation();
						if (summary.path) onOpenDiff(summary.path);
					}}
				>
					{summary.text}
				</span>
				<span className="ml-auto flex shrink-0 items-center gap-1.5">
					<StatusGlyph status={tool.status} />
					<motion.span
							animate={reduce ? undefined : { rotate: open ? 90 : 0 }}
							style={reduce && open ? { transform: "rotate(90deg)" } : undefined}
							transition={{ duration: reduce ? 0 : 0.15 }}
						className="text-ink-600 transition-colors group-hover:text-ink-400"
					>
						<IconChevronRight size={12} />
					</motion.span>
				</span>
			</button>
			<AnimatePresence initial={false}>
				{open && showOutput && (
					<motion.pre
							initial={reduce ? false : { height: 0, opacity: 0 }}
							animate={{ height: "auto", opacity: 1 }}
							exit={reduce ? { opacity: 0 } : { height: 0, opacity: 0 }}
							transition={{ duration: reduce ? 0 : 0.15, ease: EASE_OUT }}
						className="max-h-72 overflow-auto border-t border-ink-700/60 bg-ink-950/60 px-3 py-2 font-mono text-[11px] leading-relaxed whitespace-pre-wrap text-ink-400"
					>
						{output}
					</motion.pre>
				)}
			</AnimatePresence>
		</div>
	);
}

// Skip re-render unless the tool block changed identity (or the diff callback
// changed). During streaming, settled tool cards keep their reference so they
// don't re-render on every token.
function toolCardEqual(prev: Props, next: Props): boolean {
	return prev.onOpenDiff === next.onOpenDiff && prev.tool === next.tool;
}

export const ToolCardMemo = memo(ToolCard, toolCardEqual);
