import { memo, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import { EASE_OUT } from "../motionTokens";
import { IconCheck, IconCopy, IconGitFork } from "@tabler/icons-react";
import { ThinkingBlock } from "./ThinkingBlock";
import { ToolCard } from "./ToolCard";
import { ChangedFilesCard } from "./ChangedFilesCard";
import { Markdown } from "./Markdown";
import { canForkBlock, type RenderGroup } from "../transcript";

interface Props {
	group: Extract<RenderGroup, { kind: "message" }>;
	onOpenDiff: (path: string) => void;
	/** Precise message-level fork: called with the message's persisted
	 *  entryId when the hover affordance is activated. Only blocks passing
	 *  canForkBlock (settled + stamped) render the affordance; the ForkPicker
	 *  remains the fallback entry for anything without an entryId. */
	onFork?: (entryId: string) => void;
}

/** Aggregate changed files from this group's edit/write tools. No add/del
 * stats in the real data — degrade to a plain path list.
 */
function changedFilesOf(
	group: Extract<RenderGroup, { kind: "message" }>,
): { path: string }[] {
	const seen = new Set<string>();
	const files: { path: string }[] = [];
	for (const t of group.tools) {
		if (t.toolName !== "edit" && t.toolName !== "write") continue;
		const path = argsPath(t.args);
		if (path && !seen.has(path)) {
			seen.add(path);
			files.push({ path });
		}
	}
	return files;
}

function argsPath(args: unknown): string | null {
	if (!args || typeof args !== "object") return null;
	const a = args as Record<string, unknown>;
	const path = a.path ?? a.file ?? a.filename ?? a.source;
	return typeof path === "string" ? path : null;
}

/** Copy the turn's answer text, showing a transient check. */
function TurnCopyButton({ text }: { text: string }): React.JSX.Element {
	const [copied, setCopied] = useState(false);
	return (
		<button
			onClick={() => {
				void navigator.clipboard.writeText(text);
				setCopied(true);
				setTimeout(() => setCopied(false), 1500);
			}}
			className="flex h-6 w-6 items-center justify-center rounded-md text-ink-500 transition-colors hover:bg-ink-700/60 hover:text-ink-200"
			title="Copy message"
			aria-label="Copy message text"
		>
			{copied ? (
				<IconCheck size={12} className="text-accent-400" />
			) : (
				<IconCopy size={12} />
			)}
		</button>
	);
}

export function MessageRow({
	group,
	onOpenDiff,
	onFork,
}: Props): React.JSX.Element {
	const { message, tools } = group;
	const reduceMotion = useReducedMotion();
	const enter = reduceMotion
		? {}
		: {
				initial: { opacity: 0, y: 12 },
				animate: { opacity: 1, y: 0 },
				transition: { duration: 0.4, ease: EASE_OUT },
			};

	if (message.role === "user") {
		return (
				<motion.div className="mb-6 flex justify-end" {...enter}>
					<div className="max-w-[85%] rounded-lg border border-ink-700/50 bg-ink-800/70 px-4 py-2.5">
						<p className="text-[13px] leading-relaxed whitespace-pre-wrap text-ink-100 break-words">
							{message.text}
						</p>
					</div>
				</motion.div>
		);
	}

	const changedFiles = changedFilesOf(group);
	// Precise fork requires canForkBlock (settled + stamped) and a wired
	// onFork; unstamped/pending turns fall back to the ForkPicker.
	const forkable = onFork !== undefined && canForkBlock(message);
	const showActions = forkable || message.text !== "";

	return (
		<motion.div className="group/turn mb-6" {...enter}>
			{/* thinking — collapsible, above the answer; the whole turn shares
			    one left edge */}
			{message.thinking.trim() !== "" && (
				<div className="mb-2">
					<ThinkingBlock text={message.thinking} active={message.streaming} />
				</div>
			)}

			{/* assistant answer — flowing reply, no role marker */}
			{message.text && (
				<div className="mb-2">
					{message.streaming ? (
						<p className="text-[13px] leading-[1.7] text-ink-300">
							{message.text}
							<span className="ml-0.5 inline-block h-3.5 w-[2px] animate-pulse bg-accent-400 align-middle" />
						</p>
					) : (
						<Markdown text={message.text} />
					)}
				</div>
			)}

			{/* working: tool calls + changed files — below the answer */}
			{(tools.length > 0 || changedFiles.length > 0) && (
				<div>
					{tools.map((t, i) => (
						<ToolCard
							key={t.toolCallId ?? `${t.toolName}-${i}`}
							tool={t}
							onOpenDiff={onOpenDiff}
						/>
					))}
					{changedFiles.length > 0 && (
						<ChangedFilesCard files={changedFiles} onOpen={onOpenDiff} />
					)}
				</div>
			)}

			{/* turn actions — hover-revealed at the bottom of the turn: precise
			    fork directly FROM this message via its persisted entryId, and
			    copy the answer text. */}
			{showActions && (
				<div className="mt-1.5 flex items-center gap-0.5 opacity-0 transition-opacity duration-150 group-hover/turn:opacity-100 focus-within:opacity-100">
					{forkable && (
						<button
							onClick={() => onFork?.(message.entryId!)}
							className="flex h-6 w-6 items-center justify-center rounded-md text-ink-500 transition-colors hover:bg-ink-700/60 hover:text-accent-300"
							title="Fork the conversation from this message"
							aria-label="Fork from this message"
						>
							<IconGitFork size={12} />
						</button>
					)}
					{message.text !== "" && <TurnCopyButton text={message.text} />}
				</div>
			)}
		</motion.div>
	);
}

// Skip re-render unless the underlying message block or its tool blocks changed
// identity (during streaming only the streaming block gets a new reference, so
// unchanged history rows skip the expensive ReactMarkdown re-render entirely).
function messageRowEqual(prev: Props, next: Props): boolean {
	if (prev.onOpenDiff !== next.onOpenDiff) return false;
	if (prev.group.message !== next.group.message) return false;
	if (prev.onFork !== next.onFork) return false;
	const a = prev.group.tools;
	const b = next.group.tools;
	if (a.length !== b.length) return false;
	for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
	return true;
}

export const MessageRowMemo = memo(MessageRow, messageRowEqual);
