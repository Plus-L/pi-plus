// Verify frontend transcript.ts rendering logic against a real event sequence.
// Mirrors what the renderer does with each JsonAgentSessionEvent.
// Covers: text/thinking separation, streaming lifecycle, tool grouping.
import {
	buildTranscript,
	buildTranscriptFromMessages,
	groupBlocks,
	cloneTranscript,
	appendUserMessage,
	confirmPendingUser,
} from "../src/renderer/src/transcript.ts";

function createTranscriptStateForTest() {
	return {
		blocks: [],
		assistantIndex: null,
		lastAssistantMessageIndex: null,
		draft: { textByIndex: new Map(), thinkingByIndex: new Map() },
	};
}

let failures = 0;
function check(name, cond) {
	if (cond) console.log(`  ok ${name}`);
	else {
		console.log(`  FAIL ${name}`);
		failures++;
	}
}

// ---------------------------------------------------------------------------
// 1. Real deepseek sequence: "Reply with exactly: OK" (no thinking).
// ---------------------------------------------------------------------------
const realEvents = [
	{
		type: "message_start",
		message: {
			role: "user",
			content: [{ type: "text", text: "Reply with exactly: OK" }],
		},
	},
	{
		type: "message_end",
		message: {
			role: "user",
			content: [{ type: "text", text: "Reply with exactly: OK" }],
		},
	},
	{
		type: "message_update",
		assistantMessageEvent: {
			type: "text_start",
			contentIndex: 0,
			partial: { role: "assistant" },
		},
	},
	{
		type: "message_update",
		assistantMessageEvent: {
			type: "text_delta",
			contentIndex: 0,
			delta: "OK",
			partial: { role: "assistant" },
		},
	},
	{
		type: "message_update",
		assistantMessageEvent: {
			type: "text_end",
			contentIndex: 0,
			content: "OK",
			partial: { role: "assistant" },
		},
	},
	{
		type: "message_end",
		message: { role: "assistant", content: [{ type: "text", text: "OK" }] },
	},
	{ type: "agent_end", messages: [] },
	{ type: "agent_settled" },
];

console.log("1. plain text reply");
const t = buildTranscript(realEvents);
for (const b of t.blocks) {
	if (b.kind === "message")
		console.log(
			`  [${b.role}] text=${JSON.stringify(b.text)} thinking=${JSON.stringify(b.thinking)} streaming=${b.streaming}`,
		);
}
check("exactly 2 blocks", t.blocks.length === 2);
check(
	"block0 is user",
	t.blocks[0].kind === "message" &&
		t.blocks[0].role === "user" &&
		t.blocks[0].text === "Reply with exactly: OK",
);
check(
	"block1 is assistant 'OK'",
	t.blocks[1].kind === "message" &&
		t.blocks[1].role === "assistant" &&
		t.blocks[1].text === "OK",
);
check(
	"block1 streaming false",
	t.blocks[1].kind === "message" && !t.blocks[1].streaming,
);
check(
	"block1 thinking empty",
	t.blocks[1].kind === "message" && t.blocks[1].thinking === "",
);

// ---------------------------------------------------------------------------
// 2. Thinking + text interleaved: thinking must NOT leak into text.
// ---------------------------------------------------------------------------
console.log("2. thinking + text separation");
const thinkingEvents = [
	{
		type: "message_start",
		message: { role: "user", content: [{ type: "text", text: "Fix the bug" }] },
	},
	{
		type: "message_end",
		message: { role: "user", content: [{ type: "text", text: "Fix the bug" }] },
	},
	{
		type: "message_update",
		assistantMessageEvent: {
			type: "thinking_start",
			contentIndex: 0,
			partial: { role: "assistant" },
		},
	},
	{
		type: "message_update",
		assistantMessageEvent: {
			type: "thinking_delta",
			contentIndex: 0,
			delta: "Let me check the",
			partial: { role: "assistant" },
		},
	},
	{
		type: "message_update",
		assistantMessageEvent: {
			type: "thinking_delta",
			contentIndex: 0,
			delta: " auth code.",
			partial: { role: "assistant" },
		},
	},
	{
		type: "message_update",
		assistantMessageEvent: {
			type: "thinking_end",
			contentIndex: 0,
			content: "Let me check the auth code.",
			partial: { role: "assistant" },
		},
	},
	{
		type: "message_update",
		assistantMessageEvent: {
			type: "text_start",
			contentIndex: 1,
			partial: { role: "assistant" },
		},
	},
	{
		type: "message_update",
		assistantMessageEvent: {
			type: "text_delta",
			contentIndex: 1,
			delta: "Found the",
			partial: { role: "assistant" },
		},
	},
	{
		type: "message_update",
		assistantMessageEvent: {
			type: "text_delta",
			contentIndex: 1,
			delta: " bug.",
			partial: { role: "assistant" },
		},
	},
	{
		type: "message_update",
		assistantMessageEvent: {
			type: "text_end",
			contentIndex: 1,
			content: "Found the bug.",
			partial: { role: "assistant" },
		},
	},
	{
		type: "message_update",
		assistantMessageEvent: {
			type: "done",
			reason: "stop",
			message: {
				role: "assistant",
				content: [
					{ type: "thinking", thinking: "Let me check the auth code." },
					{ type: "text", text: "Found the bug." },
				],
			},
			partial: { role: "assistant" },
		},
	},
	{
		type: "message_end",
		message: {
			role: "assistant",
			content: [
				{ type: "thinking", thinking: "Let me check the auth code." },
				{ type: "text", text: "Found the bug." },
			],
		},
	},
	{ type: "agent_settled" },
];
const t2 = buildTranscript(thinkingEvents);
for (const b of t2.blocks) {
	if (b.kind === "message")
		console.log(
			`  [${b.role}] text=${JSON.stringify(b.text)} thinking=${JSON.stringify(b.thinking)} streaming=${b.streaming}`,
		);
}
const asst2 = t2.blocks.find(
	(b) => b.kind === "message" && b.role === "assistant",
);
check("assistant exists", asst2 !== undefined && asst2.kind === "message");
check(
	"thinking separated",
	asst2 &&
		asst2.kind === "message" &&
		asst2.thinking === "Let me check the auth code.",
);
check(
	"text clean (no thinking leak)",
	asst2 && asst2.kind === "message" && asst2.text === "Found the bug.",
);
check(
	"no thinking in text",
	asst2 && asst2.kind === "message" && !asst2.text.includes("Let me check"),
);
check(
	"not streaming after end",
	asst2 && asst2.kind === "message" && !asst2.streaming,
);

// ---------------------------------------------------------------------------
// 3. Tool grouping: tool_execution_start after message_end anchors to that
//    assistant message via parentIndex.
// ---------------------------------------------------------------------------
console.log("3. tool grouping");
const toolEvents = [
	{
		type: "message_start",
		message: {
			role: "user",
			content: [{ type: "text", text: "Create hello.txt" }],
		},
	},
	{
		type: "message_end",
		message: {
			role: "user",
			content: [{ type: "text", text: "Create hello.txt" }],
		},
	},
	{
		type: "message_update",
		assistantMessageEvent: {
			type: "text_delta",
			contentIndex: 0,
			delta: "On it.",
			partial: { role: "assistant" },
		},
	},
	{
		type: "message_end",
		message: { role: "assistant", content: [{ type: "text", text: "On it." }] },
	},
	{
		type: "tool_execution_start",
		toolCallId: "tc1",
		toolName: "write",
		args: { path: "C:/tmp/hello.txt" },
	},
	{
		type: "tool_execution_end",
		toolCallId: "tc1",
		toolName: "write",
		isError: false,
		result: { content: [{ type: "text", text: "ok" }] },
	},
	{ type: "agent_settled" },
];
const t3 = buildTranscript(toolEvents);
const blocks3 = t3.blocks;
const asstIdx = blocks3.findIndex(
	(b) => b.kind === "message" && b.role === "assistant",
);
const tool3 = blocks3.find((b) => b.kind === "tool");
check("assistant found", asstIdx !== -1);
check("tool block exists", tool3 !== undefined && tool3.kind === "tool");
check(
	"tool parentIndex == assistant index",
	tool3 !== undefined && tool3.kind === "tool" && tool3.parentIndex === asstIdx,
);
const groups = groupBlocks(t3.blocks);
check(
	"grouped: assistant message owns tool",
	groups.some((g) => g.kind === "message" && g.tools.length === 1),
);

// ---------------------------------------------------------------------------
// 5. Optimistic send: appendUserMessage then confirmPendingUser must not
//    duplicate the user block when the engine echoes message_start back.
// ---------------------------------------------------------------------------
console.log("5. optimistic send + dedupe");
const opt = createTranscriptStateForTest();
appendUserMessage(opt, "hi there");
check(
	"optimistic user block pending",
	opt.blocks.length === 1 &&
		opt.blocks[0].kind === "message" &&
		opt.blocks[0].role === "user" &&
		opt.blocks[0].text === "hi there" &&
		opt.blocks[0].pending === true,
);
// Engine echoes message_start -> confirm instead of duplicate.
check("confirm returned true", confirmPendingUser(opt) === true);
check(
	"block now confirmed (not pending)",
	opt.blocks.length === 1 &&
		opt.blocks[0].kind === "message" &&
		opt.blocks[0].pending === false,
);
check("no-op when nothing pending", confirmPendingUser(opt) === false);

// StrictMode regression: state updaters run twice. A shallow block clone would
// let confirmPendingUser mutate the shared block, so the 2nd run fails to find a
// pending block and duplicates the echo. cloneTranscript must deep-copy blocks.
const sm = createTranscriptStateForTest();
appendUserMessage(sm, "hi");
const sm1 = cloneTranscript(sm);
check(
	"strictmode run1 confirms",
	confirmPendingUser(sm1) === true && sm1.blocks.length === 1,
);
const sm2 = cloneTranscript(sm); // same original state, re-cloned
check(
	"strictmode run2 still pending (unmutated)",
	sm2.blocks[0].pending === true,
);
check(
	"strictmode run2 confirms again -> no duplicate",
	confirmPendingUser(sm2) === true && sm2.blocks.length === 1,
);

// Clone keeps blocks independent.
const orig = createTranscriptStateForTest();
appendUserMessage(orig, "a");
const cl = cloneTranscript(orig);
appendUserMessage(cl, "b");
check(
	"clone isolates blocks",
	orig.blocks.length === 1 && cl.blocks.length === 2,
);

// ---------------------------------------------------------------------------
// 4. History rebuild from getMessages() (switchSession path).
// ---------------------------------------------------------------------------
console.log("4. rebuild from messages");
const msgs = [
	{ role: "user", content: [{ type: "text", text: "hi" }] },
	{
		role: "assistant",
		content: [
			{ type: "thinking", thinking: "private thought" },
			{ type: "text", text: "Done." },
			{
				type: "toolCall",
				id: "tcX",
				name: "edit",
				arguments: { path: "a.ts" },
			},
		],
	},
	{
		role: "toolResult",
		toolCallId: "tcX",
		toolName: "edit",
		isError: false,
		content: [{ type: "text", text: "patched" }],
	},
];
const t4 = buildTranscriptFromMessages(msgs);
const asst4 = t4.blocks.find(
	(b) => b.kind === "message" && b.role === "assistant",
);
const tool4 = t4.blocks.find((b) => b.kind === "tool");
check(
	"rebuild: assistant text",
	asst4 && asst4.kind === "message" && asst4.text === "Done.",
);
check(
	"rebuild: assistant thinking",
	asst4 && asst4.kind === "message" && asst4.thinking === "private thought",
);
check(
	"rebuild: tool grouped to assistant",
	tool4 !== undefined && tool4.kind === "tool" && tool4.parentIndex !== null,
);
const groups4 = groupBlocks(t4.blocks);
check(
	"rebuild: group owns tool",
	groups4.some((g) => g.kind === "message" && g.tools.length === 1),
);

console.log(
	failures === 0
		? "TRANSCRIPT RENDER OK"
		: `TRANSCRIPT RENDER MISMATCH (${failures} failures)`,
);
process.exit(failures === 0 ? 0 : 1);
