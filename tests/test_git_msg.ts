/**
 * Runnable check for assistant-text extraction (src/main/git-msg.ts).
 * Run with: npm run test:git-msg
 */
import assert from "node:assert/strict";
import { extractAssistantText } from "../src/main/git-msg.ts";

function run(): void {
	// Authoritative path: last assistant message_end wins.
	const events = [
		{ type: "message_start", message: { role: "user", content: [] } },
		{
			type: "message_end",
			message: {
				role: "assistant",
				content: [
					{ type: "thinking", thinking: "skip me" },
					{ type: "text", text: "feat: add git actions" },
				],
			},
		},
	];
	assert.equal(extractAssistantText(events as never), "feat: add git actions");

	// Fallback path: no message_end -> accumulated text_delta deltas.
	const deltas = [
		{
			type: "message_update",
			assistantMessageEvent: {
				type: "text_delta",
				contentIndex: 0,
				delta: "fix: ",
			},
		},
		{
			type: "message_update",
			assistantMessageEvent: {
				type: "text_delta",
				contentIndex: 0,
				delta: "typo",
			},
		},
	];
	assert.equal(extractAssistantText(deltas as never), "fix: typo");

	// Nothing to extract.
	assert.equal(extractAssistantText([]), null);
	assert.equal(extractAssistantText([{ type: "turn_end" }] as never), null);

	console.log("✓ commit message extraction: message_end + delta fallback");
}

run();
