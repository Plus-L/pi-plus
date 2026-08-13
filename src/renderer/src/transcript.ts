import type { JsonAgentSessionEvent } from "@earendil-works/pi-coding-agent";
import type { AgentMessage } from "@earendil-works/pi-agent-core";

/** What actually gets rendered in the chat. */
export type UiBlock =
	| {
			kind: "message";
			role: "user" | "assistant";
			text: string;
			thinking: string;
			streaming: boolean;
			/** Optimistic user message rendered before the engine echoes it back. */
			pending?: boolean;
			/** Persisted session entry id (stamped via entry_appended / entry
			 *  rebuilds). Anchors prefix-preserving incremental rebuilds. */
			entryId?: string;
	  }
	| {
			kind: "tool";
			toolCallId?: string;
			toolName: string;
			args?: unknown;
			status: "running" | "done" | "error";
			output?: unknown;
			/** Index of the assistant message block that requested this tool. */
			parentIndex: number | null;
	  }
	| { kind: "unknown"; type: string };

interface AssistantDraft {
	/** Streaming text keyed by content index. */
	textByIndex: Map<number, string>;
	/** Streaming thinking keyed by content index. */
	thinkingByIndex: Map<number, string>;
}

/** Transient sub-state of an in-progress turn: what the agent is doing
 *  between agent_start and agent_settled, beyond streaming text/tools. These
 *  are the "honesty" signals — compaction / auto-retry / queued follow-ups —
 *  that pi emits but a bare spinner hides. Cleared on agent_settled. */
export interface TurnActivity {
	/** True while pi is compacting context (compaction_start → compaction_end). */
	compaction: boolean;
	/** Set while pi is in an auto-retry backoff after a failed attempt. */
	retry: { attempt: number; maxAttempts: number } | null;
	/** Steer + follow-up queue depth from the last queue_update. */
	queued: number;
}

export const EMPTY_ACTIVITY: TurnActivity = {
	compaction: false,
	retry: null,
	queued: 0,
};

/** True when there is any visible sub-state worth showing the user. */
export function hasActivity(a: TurnActivity): boolean {
	return a.compaction || a.retry !== null || a.queued > 0;
}

export interface TranscriptState {
	blocks: UiBlock[];
	/** Index of the assistant block currently being streamed, if any. */
	assistantIndex: number | null;
	/** Index of the most recent assistant message (anchor for tool grouping). */
	lastAssistantMessageIndex: number | null;
	draft: AssistantDraft;
	/** Live turn sub-state (compaction/retry/queue). Transient — cleared at
	 *  agent_settled, so it's always empty in a historical rebuild. */
	activity: TurnActivity;
}

export function createTranscriptState(): TranscriptState {
	return {
		blocks: [],
		assistantIndex: null,
		lastAssistantMessageIndex: null,
		draft: { textByIndex: new Map(), thinkingByIndex: new Map() },
		activity: EMPTY_ACTIVITY,
	};
}

/** Replace the block at `index` with `next` only if it actually changed.
 * Unchanged blocks keep their reference so memoized renderers skip re-render
 * during streaming (only the streaming block gets a new identity per token). */
function replaceBlock(
	blocks: UiBlock[],
	index: number,
	next: UiBlock,
): UiBlock[] {
	return blocks[index] === next
		? blocks
		: blocks.map((b, i) => (i === index ? next : b));
}

/** Optimistically render the user's prompt before the engine echoes it back.
 * Pure: returns a new state, sharing unchanged block references. */
export function appendUserMessage(
	state: TranscriptState,
	text: string,
): TranscriptState {
	return {
		...state,
		blocks: [
			...state.blocks,
			{
				kind: "message",
				role: "user",
				text,
				thinking: "",
				streaming: false,
				pending: true,
			},
		],
	};
}

/** Confirm the most recent pending user block when its message_start arrives,
 * so the optimistic render isn't duplicated. Pure: returns the new state, or
 * null if no pending user block was found (caller should apply the event). */
export function confirmPendingUser(
	state: TranscriptState,
): TranscriptState | null {
	for (let i = state.blocks.length - 1; i >= 0; i--) {
		const b = state.blocks[i];
		if (b.kind === "message" && b.role === "user" && b.pending) {
			return {
				...state,
				blocks: replaceBlock(state.blocks, i, { ...b, pending: false }),
			};
		}
	}
	return null;
}

function currentAssistantText(state: TranscriptState): string {
	return Array.from(state.draft.textByIndex.values()).join("");
}

function currentAssistantThinking(state: TranscriptState): string {
	return Array.from(state.draft.thinkingByIndex.values()).join("");
}

/** Pure: ensure an assistant block exists and set its text/thinking from the
 * draft. Returns the same state if nothing changed (stable refs for memo). */
function withAssistantText(
	state: TranscriptState,
	text: string,
	thinking: string,
): TranscriptState {
	let blocks = state.blocks;
	let assistantIndex = state.assistantIndex;
	let lastAssistantMessageIndex = state.lastAssistantMessageIndex;
	if (assistantIndex === null) {
		assistantIndex = blocks.length;
		lastAssistantMessageIndex = assistantIndex;
		blocks = [
			...blocks,
			{
				kind: "message",
				role: "assistant",
				text,
				thinking,
				streaming: true,
			},
		];
	} else {
		const cur = blocks[assistantIndex];
		if (
			cur.kind === "message" &&
			cur.text === text &&
			cur.thinking === thinking
		) {
			return state;
		}
		const next: UiBlock =
			cur.kind === "message"
				? { ...cur, text, thinking }
				: {
						kind: "message",
						role: "assistant",
						text,
						thinking,
						streaming: true,
					};
		blocks = replaceBlock(blocks, assistantIndex, next);
	}
	return {
		...state,
		blocks,
		assistantIndex,
		lastAssistantMessageIndex,
	};
}

/** Pure: close the streaming assistant block (streaming=false) and reset draft. */
function closeAssistant(state: TranscriptState): TranscriptState {
	if (state.assistantIndex === null) return state;
	const idx = state.assistantIndex;
	const cur = state.blocks[idx];
	const next: UiBlock =
		cur.kind === "message" ? { ...cur, streaming: false } : cur;
	return {
		...state,
		blocks: replaceBlock(state.blocks, idx, next),
		assistantIndex: null,
		lastAssistantMessageIndex: idx,
		draft: { textByIndex: new Map(), thinkingByIndex: new Map() },
	};
}

/** Pure: resync the assistant block's text/thinking from final message content. */
function resyncAssistant(
	state: TranscriptState,
	message: unknown,
): TranscriptState {
	if (state.assistantIndex === null) return state;
	const idx = state.assistantIndex;
	const text = textOfContent((message as { content?: unknown }).content);
	const thinking = thinkingOfContent(
		(message as { content?: unknown }).content,
	);
	if (text === "" && thinking === "") return state;
	const cur = state.blocks[idx];
	if (cur.kind !== "message") return state;
	if (cur.text === text && cur.thinking === thinking) return state;
	return {
		...state,
		blocks: replaceBlock(state.blocks, idx, { ...cur, text, thinking }),
	};
}

function msgRole(message: unknown): "user" | "assistant" {
	return (message as { role?: string })?.role === "user" ? "user" : "assistant";
}

interface ContentBlock {
	type?: string;
	text?: string;
	thinking?: string;
}

/** Extract text blocks only — thinking blocks have no `text` key. */
function textOfContent(content: unknown): string {
	if (Array.isArray(content)) {
		return content
			.filter(
				(b) =>
					b &&
					typeof b === "object" &&
					(b as ContentBlock).type === "text" &&
					typeof (b as ContentBlock).text === "string",
			)
			.map((b) => String((b as ContentBlock).text))
			.join("");
	}
	return "";
}

/** Extract thinking blocks only. */
function thinkingOfContent(content: unknown): string {
	if (Array.isArray(content)) {
		return content
			.filter(
				(b) =>
					b &&
					typeof b === "object" &&
					(b as ContentBlock).type === "thinking" &&
					typeof (b as ContentBlock).thinking === "string",
			)
			.map((b) => String((b as ContentBlock).thinking))
			.join("");
	}
	return "";
}

function textOfMessage(message: AgentMessage): string {
	return textOfContent((message as { content?: unknown }).content);
}

function thinkingOfMessage(message: AgentMessage): string {
	return thinkingOfContent((message as { content?: unknown }).content);
}

export function applyTranscriptEvent(
	state: TranscriptState,
	event: JsonAgentSessionEvent,
): TranscriptState {
	switch (event.type) {
		case "message_start": {
			const role = msgRole(event.message);
			const block: UiBlock = {
				kind: "message",
				role,
				text: textOfMessage(event.message as AgentMessage),
				thinking: thinkingOfMessage(event.message as AgentMessage),
				// An assistant turn is working/streaming from the moment it starts
				// until it's closed (message_end / done / agent_settled).
				streaming: role === "assistant",
			};
			const blocks = [...state.blocks, block];
			const idx = blocks.length - 1;
			return {
				...state,
				blocks,
				assistantIndex: role === "assistant" ? idx : state.assistantIndex,
				lastAssistantMessageIndex:
					role === "assistant" ? idx : state.lastAssistantMessageIndex,
			};
		}
		case "message_update": {
			const d = event.assistantMessageEvent;
			switch (d.type) {
				case "text_start":
				case "thinking_start":
				case "start":
					return withAssistantText(
						state,
						currentAssistantText(state),
						currentAssistantThinking(state),
					);
				case "text_delta": {
					const textByIndex = new Map(state.draft.textByIndex);
					textByIndex.set(
						d.contentIndex,
						(textByIndex.get(d.contentIndex) ?? "") + d.delta,
					);
					const next: TranscriptState = {
						...state,
						draft: { ...state.draft, textByIndex },
					};
					return withAssistantText(
						next,
						currentAssistantText(next),
						currentAssistantThinking(next),
					);
				}
				case "thinking_delta": {
					const thinkingByIndex = new Map(state.draft.thinkingByIndex);
					thinkingByIndex.set(
						d.contentIndex,
						(thinkingByIndex.get(d.contentIndex) ?? "") + d.delta,
					);
					const next: TranscriptState = {
						...state,
						draft: { ...state.draft, thinkingByIndex },
					};
					return withAssistantText(
						next,
						currentAssistantText(next),
						currentAssistantThinking(next),
					);
				}
				case "text_end": {
					const textByIndex = new Map(state.draft.textByIndex);
					textByIndex.set(d.contentIndex, (d as { content: string }).content);
					const next: TranscriptState = {
						...state,
						draft: { ...state.draft, textByIndex },
					};
					return withAssistantText(
						next,
						currentAssistantText(next),
						currentAssistantThinking(next),
					);
				}
				case "thinking_end": {
					const thinkingByIndex = new Map(state.draft.thinkingByIndex);
					thinkingByIndex.set(
						d.contentIndex,
						(d as { content: string }).content,
					);
					const next: TranscriptState = {
						...state,
						draft: { ...state.draft, thinkingByIndex },
					};
					return withAssistantText(
						next,
						currentAssistantText(next),
						currentAssistantThinking(next),
					);
				}
				case "done":
					return closeAssistant(state);
				case "error": {
					const textByIndex = new Map(state.draft.textByIndex);
					textByIndex.set(
						-1,
						(d.error as unknown as { errorMessage?: string }).errorMessage ??
							"(error)",
					);
					const next: TranscriptState = {
						...state,
						draft: { ...state.draft, textByIndex },
					};
					return closeAssistant(next);
				}
				case "toolcall_start":
				case "toolcall_delta":
				case "toolcall_end":
					// Tool cards come from tool_execution_* events; nothing to render here.
					return state;
				default:
					return state;
			}
		}
		case "message_end": {
			let next = state;
			if (msgRole(event.message) === "assistant")
				next = resyncAssistant(next, event.message);
			return closeAssistant(next);
		}
		case "tool_execution_start": {
			const block: UiBlock = {
				kind: "tool",
				toolCallId: event.toolCallId,
				toolName: event.toolName,
				args: event.args,
				status: "running",
				parentIndex: state.lastAssistantMessageIndex,
			};
			return { ...state, blocks: [...state.blocks, block] };
		}
		case "tool_execution_update": {
			const idx = findToolIndex(state.blocks, event.toolCallId);
			if (idx < 0) return state;
			const cur = state.blocks[idx];
			if (cur.kind !== "tool") return state;
			const output =
				(event as { partialResult?: unknown }).partialResult ?? cur.output;
			if (cur.output === output) return state;
			return {
				...state,
				blocks: replaceBlock(state.blocks, idx, { ...cur, output }),
			};
		}
		case "tool_execution_end": {
			const idx = findToolIndex(state.blocks, event.toolCallId);
			if (idx < 0) return state;
			const cur = state.blocks[idx];
			if (cur.kind !== "tool") return state;
			const output = (event as { result?: unknown }).result ?? cur.output;
			const status: "done" | "error" = event.isError ? "error" : "done";
			if (cur.output === output && cur.status === status) return state;
			return {
				...state,
				blocks: replaceBlock(state.blocks, idx, { ...cur, output, status }),
			};
		}
		case "agent_settled": {
			// Turn fully done: close any streaming block AND clear the live
			// turn activity (compaction/retry/queue). agent_end is NOT the end
			// — auto-retry / compaction can re-emit agent_start, so only the
			// settled state resets activity.
			return closeAssistant(
				state.activity === EMPTY_ACTIVITY
					? state
					: { ...state, activity: EMPTY_ACTIVITY },
			);
		}
		case "agent_end": {
			return closeAssistant(state);
		}
		case "queue_update": {
			// Steer/follow-up queue depth. Only the count matters for the UI;
			// the messages themselves are sent when their turn comes.
			const queued =
				(event.steering?.length ?? 0) + (event.followUp?.length ?? 0);
			if (state.activity.queued === queued) return state;
			return {
				...state,
				activity: { ...state.activity, queued },
			};
		}
		case "compaction_start": {
			if (state.activity.compaction) return state;
			return {
				...state,
				activity: { ...state.activity, compaction: true },
			};
		}
		case "compaction_end": {
			if (!state.activity.compaction) return state;
			return {
				...state,
				activity: { ...state.activity, compaction: false },
			};
		}
		case "auto_retry_start": {
			const retry = {
				attempt: event.attempt,
				maxAttempts: event.maxAttempts,
			};
			const cur = state.activity.retry;
			if (
				cur !== null &&
				cur.attempt === retry.attempt &&
				cur.maxAttempts === retry.maxAttempts
			)
				return state;
			return { ...state, activity: { ...state.activity, retry } };
		}
		case "auto_retry_end": {
			if (state.activity.retry === null) return state;
			return { ...state, activity: { ...state.activity, retry: null } };
		}
		case "entry_appended": {
			// Stamp the persisted entry id onto the most recent un-stamped
			// message block. Live-built transcripts then carry entryIds, so a
			// later prefix-preserving rebuild (fork) can reuse those blocks.
			// Scan stops at the first already-stamped block — stamping follows
			// append order, so everything older is stamped too.
			const entry = (event as { entry?: { id?: string; type?: string } })
				.entry;
			if (entry?.type !== "message" || typeof entry.id !== "string")
				return state;
			for (let i = state.blocks.length - 1; i >= 0; i--) {
				const b = state.blocks[i];
				if (b.kind !== "message") continue;
				if (b.entryId !== undefined) return state;
				return {
					...state,
					blocks: replaceBlock(state.blocks, i, { ...b, entryId: entry.id }),
				};
			}
			return state;
		}
		case "turn_start":
		case "turn_end":
		case "session_info_changed":
		case "thinking_level_changed":
			// Known but not rendered in the transcript stream.
			return state;
		default: {
			return {
				...state,
				blocks: [
					...state.blocks,
					{ kind: "unknown", type: (event as { type: string }).type },
				],
			};
		}
	}
}

/** Index of the last tool block with this toolCallId, or -1. */
function findToolIndex(blocks: UiBlock[], toolCallId: string): number {
	for (let i = blocks.length - 1; i >= 0; i--) {
		const b = blocks[i];
		if (b && b.kind === "tool" && b.toolCallId === toolCallId) return i;
	}
	return -1;
}

/** Flatten an event batch into a transcript. */
export function buildTranscript(
	events: Iterable<JsonAgentSessionEvent>,
): TranscriptState {
	let state = createTranscriptState();
	for (const ev of events) state = applyTranscriptEvent(state, ev);
	return state;
}

/** True when this block can be forked FROM directly (message-level precise
 *  fork): it's a message, carries its persisted entryId, and has settled —
 *  pending (optimistic, not yet persisted) and mid-stream blocks have no
 *  stable entry to fork from. Shared by the MessageRow hover affordance and
 *  the runnable check so the gate can't drift from the UI. */
export function canForkBlock(block: UiBlock): boolean {
	return (
		block.kind === "message" &&
		block.entryId !== undefined &&
		!block.streaming &&
		block.pending !== true
	);
}

// ---------------------------------------------------------------------------
// Render grouping: flat append-only stream -> message groups with their tools
// ---------------------------------------------------------------------------

export type RenderGroup =
	| {
			kind: "message";
			message: Extract<UiBlock, { kind: "message" }>;
			tools: Extract<UiBlock, { kind: "tool" }>[];
	  }
	| { kind: "tool"; tool: Extract<UiBlock, { kind: "tool" }> };

export function groupBlocks(blocks: UiBlock[]): RenderGroup[] {
	const groups: RenderGroup[] = [];
	const toolsByParent = new Map<number, Extract<UiBlock, { kind: "tool" }>[]>();
	const orphans: Extract<UiBlock, { kind: "tool" }>[] = [];

	blocks.forEach((b) => {
		if (b.kind === "tool") {
			if (b.parentIndex !== null) {
				const arr = toolsByParent.get(b.parentIndex) ?? [];
				arr.push(b);
				toolsByParent.set(b.parentIndex, arr);
			} else {
				orphans.push(b);
			}
		}
	});

	blocks.forEach((b, idx) => {
		if (b.kind === "message") {
			groups.push({
				kind: "message",
				message: b,
				tools: toolsByParent.get(idx) ?? [],
			});
		}
	});
	for (const t of orphans) groups.push({ kind: "tool", tool: t });
	return groups;
}

// ---------------------------------------------------------------------------
// Historical transcript rebuild: context-path session entries -> UiBlocks
// ---------------------------------------------------------------------------

/** Loose shape of a message entry's AgentMessage (renderer-isolated). */
interface EntryMessage {
	role?: string;
	content?: unknown;
	toolCallId?: string;
	toolName?: string;
	isError?: boolean;
}

/** Build blocks from a context path of session entries (see
 *  sessionEntries.contextPath). Message entries become message blocks
 *  (stamped with their entryId); toolResult entries become tool blocks
 *  grouped under the assistant that declared the call. Non-message entries
 *  (compaction, model changes…) are not rendered, same as before. */
export function buildTranscriptFromEntries(
	pathEntries: ReadonlyArray<{
		type: string;
		id: string;
		message?: EntryMessage;
	}>,
	prev?: TranscriptState,
): TranscriptState {
	const state = createTranscriptState();
	// toolCallId -> assistant block index, for toolResult grouping.
	const toolParentByCall = new Map<string, number>();

	for (const entry of pathEntries) {
		if (entry.type !== "message" || !entry.message) continue;
		const m = entry.message;
		if (m.role === "user") {
			state.blocks.push({
				kind: "message",
				role: "user",
				text: textOfContent(m.content),
				thinking: "",
				streaming: false,
				entryId: entry.id,
			});
			continue;
		}
		if (m.role === "assistant") {
			const idx =
				state.blocks.push({
					kind: "message",
					role: "assistant",
					text: textOfContent(m.content),
					thinking: thinkingOfContent(m.content),
					streaming: false,
					entryId: entry.id,
				}) - 1;
			state.lastAssistantMessageIndex = idx;
			// Record toolCall ids declared inside this assistant message.
			if (Array.isArray(m.content)) {
				for (const b of m.content) {
					const cb = b as { type?: string; id?: string };
					if (cb.type === "toolCall" && typeof cb.id === "string") {
						toolParentByCall.set(cb.id, idx);
					}
				}
			}
			continue;
		}
		if (m.role === "toolResult") {
			const parentIndex = m.toolCallId
				? (toolParentByCall.get(m.toolCallId) ?? null)
				: null;
			state.blocks.push({
				kind: "tool",
				toolCallId: m.toolCallId,
				toolName: m.toolName ?? "tool",
				args: undefined,
				status: m.isError ? "error" : "done",
				output: m.content,
				parentIndex,
			});
		}
	}

	// Incremental rebuild: keep the leading run of identical blocks from the
	// previous state (matched by message entryId / tool identity). Reused
	// blocks keep their object reference, so memoized rows skip re-render —
	// this is the large-session win (fork re-renders only the diverged tail).
	if (prev) {
		const n = commonPrefixLen(prev.blocks, state.blocks);
		if (n > 0) state.blocks = [...prev.blocks.slice(0, n), ...state.blocks.slice(n)];
	}
	return state;
}

/** Length of the identical leading run between two block arrays. Message
 *  blocks match by entryId (both stamped); tool blocks match when their
 *  identity and resolved state are unchanged. Stops at the first divergence. */
function commonPrefixLen(prev: UiBlock[], next: UiBlock[]): number {
	let i = 0;
	while (i < prev.length && i < next.length) {
		const a = prev[i];
		const b = next[i];
		if (a.kind === "message" && b.kind === "message") {
			// Unstamped blocks (shouldn't happen post-rebuild) can't be matched.
			if (!a.entryId || a.entryId !== b.entryId) break;
		} else if (a.kind === "tool" && b.kind === "tool") {
			if (
				a.toolCallId !== b.toolCallId ||
				a.status !== b.status ||
				a.output !== b.output
			)
				break;
		} else {
			break;
		}
		i++;
	}
	return i;
}
