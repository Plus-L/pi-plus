/**
 * Runnable check for the unified-diff parser (src/renderer/src/components/DiffSurface.tsx).
 * Run with: npm run test:diff
 * Fails if hunk line numbers, +/- classification, or file-header handling breaks.
 */
import assert from "node:assert/strict";
import { parseDiff, inlineDiff } from "../src/renderer/src/diffParse.ts";

function run(): void {
	const raw = [
		"diff --git a/src/a.ts b/src/a.ts",
		"index e69de29..c36b613 100644",
		"--- a/src/a.ts",
		"+++ b/src/a.ts",
		"@@ -1,4 +1,5 @@",
		" import { x } from './b';",
		"-const old = 1;",
		"+const fresh = 1;",
		"+const added = 2;",
		" const kept = 3;",
		"\\ No newline at end of file",
	].join("\n");

	const rows = parseDiff(raw);

	// File-level lines are outside hunks.
	assert.equal(rows[0].kind, "file");
	assert.equal(rows[1].kind, "file");
	assert.equal(rows[2].kind, "file");
	assert.equal(rows[3].kind, "file");

	// Hunk header carries both start line numbers.
	const hunk = rows[4];
	assert.equal(hunk.kind, "hunk");
	assert.equal(hunk.oldStart, 1);
	assert.equal(hunk.newStart, 1);

	// Context counts up both sides; del only old; add only new.
	const ctx = rows[5];
	assert.equal(ctx.kind, "ctx");
	assert.equal(ctx.oldNo, 1);
	assert.equal(ctx.newNo, 1);

	const del = rows[6];
	assert.equal(del.kind, "del");
	assert.equal(del.oldNo, 2);
	assert.equal(del.newNo, null);

	const add1 = rows[7];
	assert.equal(add1.kind, "add");
	assert.equal(add1.oldNo, null);
	assert.equal(add1.newNo, 2);

	const add2 = rows[8];
	assert.equal(add2.kind, "add");
	assert.equal(add2.newNo, 3);

	const ctx2 = rows[9];
	assert.equal(ctx2.kind, "ctx");
	assert.equal(ctx2.oldNo, 3);
	assert.equal(ctx2.newNo, 4);

	// "\ No newline" meta line is not misread as context.
	assert.equal(rows[10].kind, "meta");

	// A `---` inside a hunk is a deleted line, not a file header.
	const nested = parseDiff("@@ -1 +1 @@\n---not-a-header\n");
	assert.equal(nested[1].kind, "del");
	assert.equal(nested[1].text, "--not-a-header");

	// Empty input → no rows; multi-hunk numbering restarts per hunk.
	const multi = parseDiff("@@ -10 +20 @@\n+first\n@@ -30 +40 @@\n+second\n");
	assert.equal(multi[0].kind, "hunk");
	assert.equal(multi[0].oldStart, 10);
	assert.equal(multi[2].kind, "hunk");
	assert.equal(multi[2].newStart, 40);
	assert.equal(multi[3].kind, "add");
	assert.equal(multi[3].newNo, 40);

	console.log("✓ diff parser: hunks, line numbers, +/- classification correct");

	// inlineDiff: common prefix/suffix kept plain, changed middle emphasized.
	const id = inlineDiff("const old = 1;", "const fresh = 1;");
	assert.equal(
		id.oldSegs
			.filter((s) => s.e)
			.map((s) => s.t)
			.join(""),
		"old",
		"del emphasizes changed word",
	);
	assert.equal(
		id.newSegs
			.filter((s) => s.e)
			.map((s) => s.t)
			.join(""),
		"fresh",
		"add emphasizes changed word",
	);

	// Identical strings → no emphasis.
	const same = inlineDiff("a b c", "a b c");
	assert.ok(
		same.newSegs.every((s) => !s.e),
		"identical → no emphasis",
	);

	// Full replacement (no common tokens).
	const full = inlineDiff("x", "y");
	assert.equal(full.oldSegs[0]!.e, true, "full del emphasized");
	assert.equal(full.newSegs[0]!.e, true, "full add emphasized");
}

run();
