/**
 * Runnable check for the git porcelain status parser (src/main/git.ts).
 * Run with: npm run test:git-porcelain
 * Fails (non-zero exit) if the parser misreads `git status --porcelain -z`
 * records — staged/unstaged codes, untracked files, and renames.
 */
import assert from "node:assert/strict";
import { parsePorcelain } from "../src/main/git-status.ts";

function run(): void {
	// Untracked file: XY = "??".
	assert.equal(parsePorcelain("?? new.txt\0")["new.txt"], "?");

	// Staged modification: XY = "M " (index M, worktree clean) -> M.
	// Unstaged modification: XY = " M" -> M.
	assert.equal(parsePorcelain("M  a.ts\0")["a.ts"], "M");
	assert.equal(parsePorcelain(" M b.ts\0")["b.ts"], "M");

	// Staged addition -> A, deletion -> D (prefer index code over worktree).
	assert.equal(parsePorcelain("A  add.ts\0")["add.ts"], "A");
	assert.equal(parsePorcelain("D  gone.ts\0")["gone.ts"], "D");

	// Worktree deletion (index clean) -> D.
	assert.equal(parsePorcelain(" D del.ts\0")["del.ts"], "D");

	// Rename record: `-z` emits TWO NUL-separated records — "R  <new>\0<old>\0".
	// Keep the destination path; the bare source record must NOT become an
	// entry (a regression here would map the source to a garbage code).
	const renamed = parsePorcelain("R  new.ts\0old.ts\0");
	assert.equal(renamed["new.ts"], "R");
	assert.equal(renamed["old.ts"], undefined, "rename keeps destination only");

	// Defensive fallback: LF-style single record ("old -> new") also keeps the
	// destination, in case this parser ever sees non -z input.
	const lf = parsePorcelain("R  old.ts -> new.ts\0");
	assert.equal(lf["new.ts"], "R");
	assert.equal(lf["old.ts"], undefined);

	// Multiple records, NUL separated.
	const multi = parsePorcelain("M  a.ts\0?? b.md\0 D c.py\0");
	assert.deepEqual(multi, { "a.ts": "M", "b.md": "?", "c.py": "D" });

	console.log("✓ git porcelain parser: codes, untracked, renames correct");
}

run();
