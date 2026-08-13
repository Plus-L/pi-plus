/**
 * Runnable check for the incremental session-sync logic (sessionEntries.ts +
 * buildTranscriptFromEntries in transcript.ts). Run with:
 *   npm run test:session-entries
 * Fails (non-zero exit) if the visible-path walk, compaction rule, or the
 * prefix-preserving rebuild (the reference-stability contract that lets
 * memoized rows skip re-render after a fork) is broken.
 */
import assert from "node:assert/strict";
import {
	visiblePath,
	contextPath,
} from "../src/renderer/src/sessionEntries.ts";
import {
	applyTranscriptEvent,
	buildTranscriptFromEntries,
	canForkBlock,
	createTranscriptState,
} from "../src/renderer/src/transcript.ts";
import type { SessionEntry } from "../src/renderer/src/env";
import type { JsonAgentSessionEvent } from "@earendil-works/pi-coding-agent";

type Ev = JsonAgentSessionEvent;

function msgEntry(
	id: string,
	parentId: string | null,
	role: "user" | "assistant",
	text: string,
	toolCalls?: Array<{ id: string; name: string }>,
): SessionEntry {
	const content: unknown[] = [{ type: "text", text }];
	for (const tc of toolCalls ?? [])
		content.push({ type: "toolCall", id: tc.id, name: tc.name });
	return {
		type: "message",
		id,
		parentId,
		timestamp: "t",
		message: { role, content },
	};
}

function toolResultEntry(
	id: string,
	parentId: string,
	toolCallId: string,
	toolName: string,
): SessionEntry {
	return {
		type: "message",
		id,
		parentId,
		timestamp: "t",
		message: {
			role: "toolResult",
			toolCallId,
			toolName,
			content: [{ type: "text", text: "ok" }],
		},
	};
}

function compactionEntry(
	id: string,
	parentId: string,
	firstKeptEntryId: string,
): SessionEntry {
	return {
		type: "compaction",
		id,
		parentId,
		timestamp: "t",
		summary: "summarized",
		firstKeptEntryId,
	};
}

function entryAppended(id: string): Ev {
	return {
		type: "entry_appended",
		entry: { type: "message", id, parentId: null, timestamp: "t" },
	} as unknown as Ev;
}

function run(): void {
	// --- visiblePath: linear chain root→leaf order.
	const linear = [
		msgEntry("e1", null, "user", "hello"),
		msgEntry("e2", "e1", "assistant", "hi"),
		msgEntry("e3", "e2", "user", "again"),
	];
	assert.deepEqual(
		visiblePath(linear, "e3").map((e) => e.id),
		["e1", "e2", "e3"],
		"linear path walks root→leaf",
	);

	// --- visiblePath: forked tree returns only the active branch.
	const forked = [
		msgEntry("e1", null, "user", "hello"),
		msgEntry("e2", "e1", "assistant", "branch A"),
		msgEntry("e3", "e1", "assistant", "branch B"), // abandoned sibling
		msgEntry("e4", "e3", "user", "on B"),
	];
	assert.deepEqual(
		visiblePath(forked, "e4").map((e) => e.id),
		["e1", "e3", "e4"],
		"branch path excludes the abandoned sibling",
	);

	// --- contextPath: compaction trims pre-firstKept entries.
	const compacted = [
		msgEntry("e1", null, "user", "old 1"),
		msgEntry("e2", "e1", "assistant", "old 2"),
		msgEntry("e3", "e2", "user", "kept"),
		msgEntry("c1", "e3", "x", ""), // placeholder replaced below
	];
	compacted[3] = compactionEntry("c1", "e3", "e3");
	compacted.push(msgEntry("e5", "c1", "assistant", "after compaction"));
	const ctx = contextPath(compacted, "e5").map((e) => e.id);
	assert.deepEqual(
		ctx,
		["c1", "e3", "e5"],
		"compaction keeps itself + firstKept onward, omits summarized",
	);

	// --- buildTranscriptFromEntries: blocks carry entryId, tools grouped.
	const path = [
		msgEntry("u1", null, "user", "hello"),
		msgEntry("a1", "u1", "assistant", "running", [
			{ id: "call-1", name: "bash" },
		]),
		toolResultEntry("t1", "a1", "call-1", "bash"),
	];
	let st = buildTranscriptFromEntries(path);
	assert.equal(st.blocks.length, 3, "three blocks");
	assert.equal(st.blocks[0].kind === "message" && st.blocks[0].entryId, "u1");
	assert.equal(st.blocks[1].kind === "message" && st.blocks[1].entryId, "a1");
	const tool = st.blocks[2];
	assert.equal(tool.kind === "tool" && tool.toolCallId, "call-1");
	assert.equal(tool.kind === "tool" && tool.parentIndex, 1, "tool grouped under a1");

	// --- entry_appended stamps the live block (streaming path).
	let live = createTranscriptState();
	live = applyTranscriptEvent(
		live,
		{
			type: "message_start",
			message: { role: "user", content: [{ type: "text", text: "hi" }] },
		} as unknown as Ev,
	);
	live = applyTranscriptEvent(live, entryAppended("live-1"));
	assert.equal(
		live.blocks[0].kind === "message" && live.blocks[0].entryId,
		"live-1",
		"entry_appended stamps the most recent un-stamped block",
	);

	// --- THE INCREMENTAL CONTRACT: prefix reuse keeps references.
	// Session before fork: u1 → a1 → u2 → a2 (leaf a2).
	const beforeEntries = [
		msgEntry("u1", null, "user", "q1"),
		msgEntry("a1", "u1", "assistant", "r1"),
		msgEntry("u2", "a1", "user", "q2"),
		msgEntry("a2", "u2", "assistant", "r2"),
	];
	const before = buildTranscriptFromEntries(
		visiblePath(beforeEntries, "a2"),
	);
	const beforeRefs = before.blocks.map((b) => b);

	// Fork from u2: storage keeps a2 as an abandoned sibling; the new leaf is
	// a3 (parent u2). Visible path becomes u1 → a1 → u2 → a3.
	const afterEntries = [
		...beforeEntries,
		msgEntry("a3", "u2", "assistant", "r3 (new branch)"),
	];
	const after = buildTranscriptFromEntries(
		visiblePath(afterEntries, "a3"),
		before,
	);

	// The first three blocks (u1, a1, u2) must be reference-identical to the
	// pre-fork blocks — memoized rows skip re-render. Only the tail rebuilds.
	assert.equal(
		after.blocks.length,
		4,
		"forked transcript has the new branch tail",
	);
	for (let i = 0; i < 3; i++) {
		assert.equal(
			after.blocks[i],
			beforeRefs[i],
			`prefix block ${i} keeps its reference after fork`,
		);
	}
	assert.notEqual(
		after.blocks[3],
		beforeRefs[3],
		"diverged tail block is rebuilt (old a2 replaced by a3)",
	);
	assert.equal(
		after.blocks[3].kind === "message" && after.blocks[3].entryId,
		"a3",
		"tail is the new branch entry",
	);

	// --- Full divergence: no shared prefix → everything rebuilds safely.
	const unrelated = buildTranscriptFromEntries(
		[msgEntry("z1", null, "user", "other session")],
		before,
	);
	assert.equal(unrelated.blocks.length, 1);
	assert.notEqual(unrelated.blocks[0], beforeRefs[0]);

	// --- entryId → precise-fork gate (canForkBlock). Both entryId sources
	//     must yield forkable blocks; non-candidates must be rejected.
	// Rebuild path: entries carry ids → settled blocks are forkable.
	assert.equal(
		canForkBlock(after.blocks[0]),
		true,
		"rebuilt settled block with entryId is forkable",
	);
	// Live path: entry_appended stamps → forkable.
	assert.equal(
		canForkBlock(live.blocks[0]),
		true,
		"live block stamped by entry_appended is forkable",
	);
	// Live path before the stamp arrives → NOT forkable (nothing to fork from).
	let pendingState = createTranscriptState();
	pendingState = applyTranscriptEvent(
		pendingState,
		{
			type: "message_start",
			message: { role: "user", content: [{ type: "text", text: "x" }] },
		} as unknown as Ev,
	);
	assert.equal(
		canForkBlock(pendingState.blocks[0]),
		false,
		"un-stamped pending block is not forkable",
	);
	// Optimistic pending flag alone also blocks (belt + braces with the stamp).
	const optimistic = { ...after.blocks[0], pending: true };
	assert.equal(
		canForkBlock(optimistic),
		false,
		"pending:true block is not forkable even when stamped",
	);
	// Streaming block is not forkable (partial turn).
	const streaming = { ...after.blocks[0], streaming: true };
	assert.equal(
		canForkBlock(streaming),
		false,
		"streaming block is not forkable",
	);
	// Tool blocks are never fork candidates.
	assert.equal(
		canForkBlock({ kind: "tool", toolName: "bash", status: "done", parentIndex: null }),
		false,
		"tool block is not forkable",
	);

	console.log(
		"✓ session-entries: path walk, compaction rule, incremental fork rebuild, fork gate",
	);
}

run();
