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

export interface TranscriptState {
	blocks: UiBlock[];
	/** Index of the assistant block currently being streamed, if any. */
	assistantIndex: number | null;
	/** Index of the most recent assistant message (anchor for tool grouping). */
	lastAssistantMessageIndex: number | null;
	draft: AssistantDraft;
}

export function createTranscriptState(): TranscriptState {
	return {
		blocks: [],
		assistantIndex: null,
		lastAssistantMessageIndex: null,
		draft: { textByIndex: new Map(), thinkingByIndex: new Map() },
	};
}

/** Immutable clone so callers can patch a transcript without mutating state.
 * Blocks are deep-copied (not shared references): React StrictMode double-invokes
 * state updaters, so mutating a shared block would corrupt the previous state
 * and cause double renders (e.g. a duplicated user message). */
export function cloneTranscript(state: TranscriptState): TranscriptState {
	return {
		blocks: state.blocks.map((b) => ({ ...b })),
		assistantIndex: state.assistantIndex,
		lastAssistantMessageIndex: state.lastAssistantMessageIndex,
		draft: {
			textByIndex: new Map(state.draft.textByIndex),
			thinkingByIndex: new Map(state.draft.thinkingByIndex),
		},
	};
}

/** Optimistically render the user's prompt before the engine echoes it back. */
export function appendUserMessage(state: TranscriptState, text: string): void {
	state.blocks.push({
		kind: "message",
		role: "user",
		text,
		thinking: "",
		streaming: false,
		pending: true,
	});
}

/** Confirm the most recent pending user block when its message_start arrives,
 * so the optimistic render isn't duplicated. Returns true if one was found. */
export function confirmPendingUser(state: TranscriptState): boolean {
	for (let i = state.blocks.length - 1; i >= 0; i--) {
		const b = state.blocks[i];
		if (b.kind === "message" && b.role === "user" && b.pending) {
			b.pending = false;
			return true;
		}
	}
	return false;
}

function currentAssistantText(state: TranscriptState): string {
	return Array.from(state.draft.textByIndex.values()).join("");
}

function currentAssistantThinking(state: TranscriptState): string {
	return Array.from(state.draft.thinkingByIndex.values()).join("");
}

function ensureAssistant(state: TranscriptState): void {
	if (state.assistantIndex === null) {
		state.assistantIndex =
			state.blocks.push({
				kind: "message",
				role: "assistant",
				text: "",
				thinking: "",
				streaming: true,
			}) - 1;
		state.lastAssistantMessageIndex = state.assistantIndex;
	}
}

function syncAssistant(state: TranscriptState): void {
	if (state.assistantIndex === null) return;
	const b = state.blocks[state.assistantIndex];
	if (b && b.kind === "message") {
		b.text = currentAssistantText(state);
		b.thinking = currentAssistantThinking(state);
	}
}

function closeAssistant(state: TranscriptState): void {
	if (state.assistantIndex !== null) {
		const b = state.blocks[state.assistantIndex];
		if (b && b.kind === "message") {
			b.text = currentAssistantText(state);
			b.thinking = currentAssistantThinking(state);
			b.streaming = false;
		}
		state.lastAssistantMessageIndex = state.assistantIndex;
	}
	state.assistantIndex = null;
	state.draft.textByIndex.clear();
	state.draft.thinkingByIndex.clear();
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

/** Authority-resync a message block from the final message content. */
function resyncAssistant(state: TranscriptState, message: unknown): void {
	if (state.assistantIndex === null) return;
	const b = state.blocks[state.assistantIndex];
	if (b && b.kind === "message") {
		const text = textOfContent((message as { content?: unknown }).content);
		const thinking = thinkingOfContent(
			(message as { content?: unknown }).content,
		);
		if (text !== "" || thinking !== "") {
			b.text = text;
			b.thinking = thinking;
		}
	}
}

export function applyTranscriptEvent(
	state: TranscriptState,
	event: JsonAgentSessionEvent,
): void {
	switch (event.type) {
		case "message_start": {
			const role = msgRole(event.message);
			const idx =
				state.blocks.push({
					kind: "message",
					role,
					text: textOfMessage(event.message as AgentMessage),
					thinking: thinkingOfMessage(event.message as AgentMessage),
					// An assistant turn is working/streaming from the moment it starts
					// until it's closed (message_end / done / agent_settled).
					streaming: role === "assistant",
				}) - 1;
			if (role === "assistant") {
				state.assistantIndex = idx;
				state.lastAssistantMessageIndex = idx;
			}
			break;
		}
		case "message_update": {
			const d = event.assistantMessageEvent;
			switch (d.type) {
				case "text_start":
				case "thinking_start":
				case "start":
					ensureAssistant(state);
					syncAssistant(state);
					break;
				case "text_delta":
					ensureAssistant(state);
					state.draft.textByIndex.set(
						d.contentIndex,
						(state.draft.textByIndex.get(d.contentIndex) ?? "") + d.delta,
					);
					syncAssistant(state);
					break;
				case "thinking_delta":
					ensureAssistant(state);
					state.draft.thinkingByIndex.set(
						d.contentIndex,
						(state.draft.thinkingByIndex.get(d.contentIndex) ?? "") + d.delta,
					);
					syncAssistant(state);
					break;
				case "text_end":
					ensureAssistant(state);
					state.draft.textByIndex.set(
						d.contentIndex,
						(d as { content: string }).content,
					);
					syncAssistant(state);
					break;
				case "thinking_end":
					ensureAssistant(state);
					state.draft.thinkingByIndex.set(
						d.contentIndex,
						(d as { content: string }).content,
					);
					syncAssistant(state);
					break;
				case "done":
					closeAssistant(state);
					break;
				case "error":
					ensureAssistant(state);
					state.draft.textByIndex.set(
						-1,
						(d.error as unknown as { errorMessage?: string }).errorMessage ??
							"(error)",
					);
					closeAssistant(state);
					break;
				case "toolcall_start":
				case "toolcall_delta":
				case "toolcall_end":
					// Tool cards come from tool_execution_* events; nothing to render here.
					break;
				default:
					break;
			}
			break;
		}
		case "message_end": {
			if (msgRole(event.message) === "assistant")
				resyncAssistant(state, event.message);
			closeAssistant(state);
			break;
		}
		case "tool_execution_start": {
			state.blocks.push({
				kind: "tool",
				toolCallId: event.toolCallId,
				toolName: event.toolName,
				args: event.args,
				status: "running",
				parentIndex: state.lastAssistantMessageIndex,
			});
			break;
		}
		case "tool_execution_update": {
			const last = findTool(state, event.toolCallId);
			if (last)
				last.output =
					(event as { partialResult?: unknown }).partialResult ?? last.output;
			break;
		}
		case "tool_execution_end": {
			const last = findTool(state, event.toolCallId);
			if (last) {
				last.output = (event as { result?: unknown }).result ?? last.output;
				last.status = event.isError ? "error" : "done";
			}
			break;
		}
		case "agent_settled":
		case "agent_end": {
			closeAssistant(state);
			break;
		}
		case "turn_start":
		case "turn_end":
		case "queue_update":
		case "entry_appended":
		case "session_info_changed":
		case "thinking_level_changed":
		case "compaction_start":
		case "compaction_end":
		case "auto_retry_start":
		case "auto_retry_end":
			// Known but not rendered in the transcript stream.
			break;
		default: {
			state.blocks.push({
				kind: "unknown",
				type: (event as { type: string }).type,
			});
		}
	}
}

function findTool(
	state: TranscriptState,
	toolCallId: string,
): Extract<UiBlock, { kind: "tool" }> | undefined {
	for (let i = state.blocks.length - 1; i >= 0; i--) {
		const b = state.blocks[i];
		if (b && b.kind === "tool" && b.toolCallId === toolCallId) return b;
	}
	return undefined;
}

/** Flatten an event batch into a transcript. */
export function buildTranscript(
	events: Iterable<JsonAgentSessionEvent>,
): TranscriptState {
	const state = createTranscriptState();
	for (const ev of events) applyTranscriptEvent(state, ev);
	return state;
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
// Historical transcript rebuild (switchSession): messages -> UiBlocks
// ---------------------------------------------------------------------------

/** Rebuild a transcript from getMessages() output (no streaming). */
export function buildTranscriptFromMessages(
	messages: unknown[],
): TranscriptState {
	const state = createTranscriptState();
	// toolCallId -> assistant block index, for toolResult grouping.
	const toolParentByCall = new Map<string, number>();

	messages.forEach((raw) => {
		const m = raw as {
			role?: string;
			name?: string;
			content?: unknown;
			toolCallId?: string;
			toolName?: string;
			isError?: boolean;
		};
		if (m.role === "user") {
			state.blocks.push({
				kind: "message",
				role: "user",
				text: textOfContent(m.content),
				thinking: "",
				streaming: false,
			});
			return;
		}
		if (m.role === "assistant") {
			const idx =
				state.blocks.push({
					kind: "message",
					role: "assistant",
					text: textOfContent(m.content),
					thinking: thinkingOfContent(m.content),
					streaming: false,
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
			return;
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
	});
	return state;
}
