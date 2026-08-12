/**
 * Runnable check for the path-traversal guard (src/main/fs-path.ts).
 * Run with: npm run test:fs-path
 * Fails (non-zero exit) if the guard stops blocking traversal.
 */
import assert from "node:assert/strict";
import { join } from "node:path";
import { joinWithinRoot, resolveWithinRoot } from "../src/main/fs-path.ts";

const ROOT = join("C:", "project", "app");

/** Normalize to forward slashes so assertions are platform-independent. */
const norm = (s: string | null): string | null =>
	s === null ? null : s.replace(/\\/g, "/");

function run(): void {
	// Allowed: files inside the root.
	const ok = resolveWithinRoot(ROOT, "src/main.ts");
	assert.ok(ok, "inner file should resolve");
	assert.equal(norm(ok), "C:/project/app/src/main.ts");

	// Allowed: nested dirs.
	assert.ok(resolveWithinRoot(ROOT, "a/b/c/file.ts"));

	// Blocked: explicit parent traversal.
	assert.equal(resolveWithinRoot(ROOT, "../secret.txt"), null);
	assert.equal(resolveWithinRoot(ROOT, "../../etc/passwd"), null);

	// Blocked: traversal hidden mid-path.
	assert.equal(resolveWithinRoot(ROOT, "src/../../secret"), null);

	// Blocked: absolute path outside the root.
	assert.equal(resolveWithinRoot(ROOT, "C:/Windows/system32/config"), null);
	assert.equal(resolveWithinRoot(ROOT, "D:/other/file"), null);

	// Blocked: the root itself is not a file target.
	assert.equal(resolveWithinRoot(ROOT, ""), null);

	// joinWithinRoot: the root is a valid DIRECTORY target (listDir).
	assert.equal(norm(joinWithinRoot(ROOT, "")), "C:/project/app");
	assert.equal(norm(joinWithinRoot(ROOT, "src")), "C:/project/app/src");
	assert.equal(joinWithinRoot(ROOT, "../escape"), null);

	console.log("✓ fs-path guard: all traversal cases blocked correctly");
}

run();
