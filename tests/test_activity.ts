/**
 * Runnable check for the turn-activity reducer (the compaction / auto-retry /
 * queue_update handling in src/renderer/src/transcript.ts). Run with:
 *   npm run test:activity
 * Fails (non-zero exit) if the activity flags don't toggle on the right
 * events, if agent_settled doesn't clear them, or if plain streaming deltas
 * needlessly recreate the activity reference (which would re-render the chips
 * on every token).
 */
import assert from "node:assert/strict";
import {
	EMPTY_ACTIVITY,
	applyTranscriptEvent,
	createTranscriptState,
	hasActivity,
} from "../src/renderer/src/transcript.ts";
import type { JsonAgentSessionEvent } from "@earendil-works/pi-coding-agent";

type Ev = JsonAgentSessionEvent;

function compactionStart(): Ev {
	return { type: "compaction_start", reason: "threshold" } as unknown as Ev;
}
function compactionEnd(): Ev {
	return {
		type: "compaction_end",
		reason: "threshold",
		result: undefined,
		aborted: false,
		willRetry: false,
	} as unknown as Ev;
}
function retryStart(attempt: number, maxAttempts: number): Ev {
	return {
		type: "auto_retry_start",
		attempt,
		maxAttempts,
		delayMs: 500,
		errorMessage: "boom",
	} as unknown as Ev;
}
function retryEnd(): Ev {
	return { type: "auto_retry_end", success: true, attempt: 2 } as unknown as Ev;
}
function queueUpdate(steering: number, followUp: number): Ev {
	return {
		type: "queue_update",
		steering: new Array(steering).fill("x"),
		followUp: new Array(followUp).fill("x"),
	} as unknown as Ev;
}
function textDelta(contentIndex: number, delta: string): Ev {
	return {
		type: "message_update",
		assistantMessageEvent: { type: "text_delta", contentIndex, delta },
	} as unknown as Ev;
}
function messageStartAssistant(): Ev {
	return {
		type: "message_start",
		message: { role: "assistant", content: [{ type: "text", text: "" }] },
	} as unknown as Ev;
}
function agentSettled(): Ev {
	return { type: "agent_settled" } as unknown as Ev;
}

function run(): void {
	// --- compaction toggles and clears.
	let s = createTranscriptState();
	assert.equal(hasActivity(s.activity), false, "fresh state has no activity");
	s = applyTranscriptEvent(s, compactionStart());
	assert.equal(s.activity.compaction, true, "compaction_start sets flag");
	assert.equal(hasActivity(s.activity), true, "compaction is visible activity");
	s = applyTranscriptEvent(s, compactionEnd());
	assert.equal(s.activity.compaction, false, "compaction_end clears flag");

	// --- retry records attempt/maxAttempts, then clears on retry_end.
	s = applyTranscriptEvent(s, retryStart(2, 3));
	assert.deepEqual(
		s.activity.retry,
		{ attempt: 2, maxAttempts: 3 },
		"retry_start records attempt + maxAttempts",
	);
	s = applyTranscriptEvent(s, retryEnd());
	assert.equal(s.activity.retry, null, "retry_end clears retry");

	// --- queue_update sums steering + followUp depths.
	s = applyTranscriptEvent(s, queueUpdate(2, 1));
	assert.equal(s.activity.queued, 3, "queued = steering + followUp");
	s = applyTranscriptEvent(s, queueUpdate(0, 0));
	assert.equal(s.activity.queued, 0, "empty queue_update zeros the depth");

	// --- agent_settled clears ALL activity in one step.
	s = applyTranscriptEvent(s, compactionStart());
	s = applyTranscriptEvent(s, retryStart(1, 2));
	s = applyTranscriptEvent(s, queueUpdate(1, 1));
	assert.ok(hasActivity(s.activity), "activity accumulated mid-turn");
	s = applyTranscriptEvent(s, agentSettled());
	assert.equal(
		s.activity,
		EMPTY_ACTIVITY,
		"agent_settled resets to the shared EMPTY_ACTIVITY object",
	);
	assert.equal(hasActivity(s.activity), false, "nothing visible after settle");

	// --- idempotence: repeating the same event returns the SAME state ref
	// (no needless re-render). The reducer must no-op when nothing changes.
	s = applyTranscriptEvent(s, compactionStart());
	const before = s;
	s = applyTranscriptEvent(s, compactionStart());
	assert.equal(
		s,
		before,
		"repeated compaction_start returns the same state reference",
	);
	s = applyTranscriptEvent(s, compactionEnd());
	const afterEnd = s;
	s = applyTranscriptEvent(s, compactionEnd());
	assert.equal(
		s,
		afterEnd,
		"repeated compaction_end returns the same state reference",
	);

	// --- performance invariant: a streaming text delta does NOT recreate the
	// activity object reference. This is what lets TurnActivityIndicatorMemo
	// skip re-rendering on every token during a normal turn.
	s = applyTranscriptEvent(s, messageStartAssistant());
	const activityRef = s.activity;
	s = applyTranscriptEvent(s, textDelta(0, "H"));
	s = applyTranscriptEvent(s, textDelta(0, "i"));
	assert.equal(
		s.activity,
		activityRef,
		"streaming deltas carry the activity reference unchanged",
	);

	console.log(
		"✓ turn-activity reducer: compaction/retry/queue toggle, settle clears, refs stable",
	);
}

run();
