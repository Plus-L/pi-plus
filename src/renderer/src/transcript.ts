import type { JsonAgentSessionEvent } from "@earendil-works/pi-coding-agent";
import type { AgentMessage } from "@earendil-works/pi-agent-core";

/** What actually gets rendered in the chat. */
export type UiBlock =
  | { kind: "message"; role: "user" | "assistant"; text: string; streaming: boolean }
  | {
      kind: "tool";
      toolCallId?: string;
      toolName: string;
      args?: unknown;
      status: "running" | "done" | "error";
      output?: unknown;
    }
  | { kind: "unknown"; type: string };

interface AssistantDraft {
  /** Streaming text keyed by content index (thinking + text interleaved). */
  byIndex: Map<number, string>;
}

export interface TranscriptState {
  blocks: UiBlock[];
  /** Index of the assistant block currently being streamed, if any. */
  assistantIndex: number | null;
  draft: AssistantDraft;
}

export function createTranscriptState(): TranscriptState {
  return { blocks: [], assistantIndex: null, draft: { byIndex: new Map() } };
}

function currentAssistantText(state: TranscriptState): string {
  return Array.from(state.draft.byIndex.values()).join("");
}

function ensureAssistant(state: TranscriptState): void {
  if (state.assistantIndex === null) {
    state.assistantIndex = state.blocks.push({ kind: "message", role: "assistant", text: "", streaming: true }) - 1;
  }
}

function syncAssistant(state: TranscriptState): void {
  if (state.assistantIndex === null) return;
  const b = state.blocks[state.assistantIndex];
  if (b && b.kind === "message") b.text = currentAssistantText(state);
}

function closeAssistant(state: TranscriptState): void {
  if (state.assistantIndex !== null) {
    const b = state.blocks[state.assistantIndex];
    if (b && b.kind === "message") {
      b.text = currentAssistantText(state);
      b.streaming = false;
    }
  }
  state.assistantIndex = null;
  state.draft.byIndex.clear();
}

function msgRole(message: unknown): "user" | "assistant" {
  return (message as { role?: string })?.role === "user" ? "user" : "assistant";
}

function textOfMessage(message: AgentMessage): string {
  const content = (message as { content?: unknown }).content;
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .filter((b) => b && typeof b === "object" && "text" in b)
      .map((b) => String((b as { text: unknown }).text))
      .join("");
  }
  return "";
}

export function applyTranscriptEvent(state: TranscriptState, event: JsonAgentSessionEvent): void {
  switch (event.type) {
    case "message_start": {
      state.blocks.push({ kind: "message", role: msgRole(event.message), text: textOfMessage(event.message as AgentMessage), streaming: false });
      break;
    }
    case "message_update": {
      const d = event.assistantMessageEvent;
      switch (d.type) {
        case "text_delta":
        case "thinking_delta":
          ensureAssistant(state);
          state.draft.byIndex.set(d.contentIndex, (state.draft.byIndex.get(d.contentIndex) ?? "") + d.delta);
          syncAssistant(state);
          break;
        case "text_end":
        case "thinking_end":
          ensureAssistant(state);
          state.draft.byIndex.set(d.contentIndex, (d as { content: string }).content);
          syncAssistant(state);
          break;
        case "done":
          closeAssistant(state);
          break;
        case "error":
          ensureAssistant(state);
          state.draft.byIndex.set(-1, (d.error as unknown as { errorMessage?: string }).errorMessage ?? "(error)");
          closeAssistant(state);
          break;
        default:
          break;
      }
      break;
    }
    case "message_end": {
      closeAssistant(state);
      break;
    }
    case "tool_execution_start": {
      state.blocks.push({ kind: "tool", toolCallId: event.toolCallId, toolName: event.toolName, args: event.args, status: "running" });
      break;
    }
    case "tool_execution_update": {
      const last = findTool(state, event.toolCallId);
      if (last) last.output = (event as { partialResult?: unknown }).partialResult ?? last.output;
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
    default: {
      state.blocks.push({ kind: "unknown", type: (event as { type: string }).type });
    }
  }
}

function findTool(state: TranscriptState, toolCallId: string): Extract<UiBlock, { kind: "tool" }> | undefined {
  for (let i = state.blocks.length - 1; i >= 0; i--) {
    const b = state.blocks[i];
    if (b && b.kind === "tool" && b.toolCallId === toolCallId) return b;
  }
  return undefined;
}

/** Flatten an event batch into a transcript. */
export function buildTranscript(events: Iterable<JsonAgentSessionEvent>): TranscriptState {
  const state = createTranscriptState();
  for (const ev of events) applyTranscriptEvent(state, ev);
  return state;
}