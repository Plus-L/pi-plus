/**
 * Runnable check for the immutable transcript reducer (src/renderer/src/
 * transcript.ts). Run with: npm run test:transcript
 * Fails (non-zero exit) if the reducer mutates state, reuses stale references
 * for changed blocks, or misassembles streaming text.
 */
import assert from "node:assert/strict";
import {
	appendUserMessage,
	applyTranscriptEvent,
	confirmPendingUser,
	createTranscriptState,
	groupBlocks,
} from "../src/renderer/src/transcript.ts";
import type { JsonAgentSessionEvent } from "@earendil-works/pi-coding-agent";

type Ev = JsonAgentSessionEvent;

function textDelta(contentIndex: number, delta: string): Ev {
	return {
		type: "message_update",
		assistantMessageEvent: { type: "text_delta", contentIndex, delta },
	} as unknown as Ev;
}

function messageStart(role: "user" | "assistant", text = ""): Ev {
	return {
		type: "message_start",
		message: { role, content: [{ type: "text", text }] },
	} as unknown as Ev;
}

function messageEnd(role: "user" | "assistant"): Ev {
	return {
		type: "message_end",
		message: { role, content: [] },
	} as unknown as Ev;
}

function toolStart(id: string, name: string): Ev {
	return {
		type: "tool_execution_start",
		toolCallId: id,
		toolName: name,
		args: { path: "a.ts" },
	} as unknown as Ev;
}

function toolEnd(id: string, result: string, isError = false): Ev {
	return {
		type: "tool_execution_end",
		toolCallId: id,
		result: { content: [{ type: "text", text: result }] },
		isError,
	} as unknown as Ev;
}

function run(): void {
	// --- Immutability: the input state is never mutated; unchanged blocks keep
	// their reference so memoized rows can skip re-render during streaming.
	let s = createTranscriptState();
	// A user turn + a fully-settled assistant turn (message_end applied).
	s = applyTranscriptEvent(s, messageStart("user", "hello"));
	s = applyTranscriptEvent(s, messageStart("assistant", "hi"));
	s = applyTranscriptEvent(s, messageEnd("assistant"));
	const userBlock = s.blocks[0];
	const firstAssistant = s.blocks[1];

	// Streaming a NEW assistant turn must not mutate the settled blocks.
	const s2 = s;
	s = applyTranscriptEvent(s, messageStart("assistant", ""));
	assert.notEqual(s, s2, "new state identity");
	assert.equal(s.blocks[0], userBlock, "settled user block ref must be stable");
	assert.equal(
		s.blocks[1],
		firstAssistant,
		"settled assistant block ref must be stable",
	);

	// --- Streaming text assembly: deltas accumulate onto the assistant block.
	const textBefore = s.blocks[2];
	let streamed = s;
	for (const ch of ["H", "e", "llo"]) {
		streamed = applyTranscriptEvent(streamed, textDelta(0, ch));
	}
	const textAfter = streamed.blocks[2];
	assert.notEqual(textAfter, textBefore, "streaming block gets a new ref");
	assert.equal(
		textAfter.kind === "message" ? textAfter.text : "",
		"Hello",
		"text deltas assembled",
	);
	// Settled blocks stay stable across streaming.
	assert.equal(streamed.blocks[0], userBlock);
	assert.equal(streamed.blocks[1], firstAssistant);
	streamed = applyTranscriptEvent(streamed, messageEnd("assistant"));
	assert.equal(
		(streamed.blocks[2] as { streaming?: boolean }).streaming,
		false,
		"message_end closes streaming",
	);

	// --- Tool events update only the tool block.
	let t = streamed;
	const blockCount = t.blocks.length;
	t = applyTranscriptEvent(t, toolStart("call-1", "bash"));
	assert.equal(t.blocks.length, blockCount + 1, "tool start appends a block");
	const toolBlock = t.blocks[t.blocks.length - 1];
	assert.equal(toolBlock.kind, "tool", "tool start appended a tool block");
	t = applyTranscriptEvent(t, toolEnd("call-1", "done"));
	assert.equal(t.blocks.length, blockCount + 1, "tool end does not append");
	assert.equal(
		(t.blocks[t.blocks.length - 1] as { status?: string }).status,
		"done",
		"tool status resolves",
	);
	assert.equal(t.blocks[0], userBlock, "tool end keeps earlier blocks stable");

	// --- confirmPendingUser: optimistic user message is confirmed once.
	let p = createTranscriptState();
	p = appendUserMessage(p, "draft prompt");
	const pendingBlock = p.blocks[0];
	assert.equal(
		(pendingBlock as { pending?: boolean }).pending,
		true,
		"appendUserMessage marks pending",
	);
	const confirmed = confirmPendingUser(p);
	assert.ok(confirmed, "pending user message found");
	assert.notEqual(confirmed, p, "confirm returns a new state");
	assert.equal(
		(confirmed.blocks[0] as { pending?: boolean }).pending,
		false,
		"pending cleared",
	);
	assert.equal(
		confirmPendingUser(confirmed),
		null,
		"second confirm finds nothing (null)",
	);

	// --- groupBlocks: message groups carry their tools.
	const g = groupBlocks(t.blocks);
	const last = g[g.length - 1];
	assert.equal(last.kind, "message", "tool is grouped under its message");
	assert.equal(last.tools.length, 1, "one tool attached");

	console.log("✓ transcript reducer: immutable, ref-stable, streams correctly");
}

run();
