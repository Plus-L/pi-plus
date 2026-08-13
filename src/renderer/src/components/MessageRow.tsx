import { memo } from "react";
import { motion, useReducedMotion } from "motion/react";
import { EASE_OUT } from "../motionTokens";
import { IconGitFork } from "@tabler/icons-react";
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
						<p className="text-[13px] leading-relaxed text-ink-100">
							{message.text}
						</p>
					</div>
				</motion.div>
		);
	}

	const changedFiles = changedFilesOf(group);

	return (
		<motion.div className="mb-6" {...enter}>
			{/* thinking — collapsible, separate from the answer; indented to the
			    answer column (ml-8) so the whole turn shares one left edge */}
			{message.thinking.trim() !== "" && (
				<div className="mb-2 ml-8">
					<ThinkingBlock text={message.thinking} active={message.streaming} />
				</div>
			)}

			{/* assistant answer — quiet role marker + flowing reply */}
			{message.text && (
				<div className="group/turn mb-2 flex gap-3">
					{/* fork action — hover-revealed on the row, before the role
					    marker. Precise: forks directly FROM this message via its
					    persisted entryId. Only rendered when the block passes
					    canForkBlock (settled + stamped) and onFork is wired;
					    unstamped/pending turns fall back to the ForkPicker. */}
					{onFork && canForkBlock(message) && (
						<button
							onClick={() => onFork(message.entryId!)}
							className="mt-0.5 h-5 w-5 shrink-0 rounded-md border border-ink-700/60 bg-ink-800/60 text-ink-500 opacity-0 transition-all duration-150 hover:border-accent-500/50 hover:text-accent-300 focus-visible:opacity-100 group-hover/turn:opacity-100"
							title="Fork the conversation from this message"
							aria-label="Fork from this message"
						>
							<IconGitFork size={12} className="mx-auto" />
						</button>
					)}
					{/* role marker: the pixel π+ mark (mark.svg) on a dark chip, anchors each turn.
					    Border picks up the accent while the turn streams so the live turn reads. */}
					<div
						className={`mt-0.5 flex h-5 w-5 shrink-0 select-none items-center justify-center rounded-md border bg-ink-800/60 transition-colors ${
							message.streaming
								? "border-accent-500/50"
								: "border-ink-700/60"
						}`}
						aria-hidden
					>
						<img src="/mark.svg" alt="" className="h-4 w-4" />
					</div>
					<div className="min-w-0 flex-1">
						{message.streaming ? (
							<p className="text-[13px] leading-[1.7] text-ink-300">
								{message.text}
								<span className="ml-0.5 inline-block h-3.5 w-[2px] animate-pulse bg-accent-400 align-middle" />
							</p>
						) : (
							<Markdown text={message.text} />
						)}
					</div>
				</div>
			)}

			{/* working: tool calls + changed files — nested under the answer */}
			{(tools.length > 0 || changedFiles.length > 0) && (
				<div className="ml-8">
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
