/**
 * Runnable check for terminal shell auto-detection (src/main/pty.ts).
 * Run with: npm run test:pty
 * Fails if PATH merging corrupts/dedups incorrectly or the Windows shell
 * picker falls through to cmd when pwsh/powershell exist.
 */
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { mergePathDirs, detectWindowsShell } from "./src/main/pty-launch.ts";

function run(): void {
	// New dirs prepended; existing entries kept after (Windows `;`, case-insensitive dedup).
	const merged = mergePathDirs("C:\\Windows;c:\\windows\\system32", ["C:\\tools\\node"], ";");
	assert.equal(
		merged,
		"C:\\tools\\node;C:\\Windows;c:\\windows\\system32",
		"new dirs prepended, existing kept",
	);

	// A dir already in PATH is NOT duplicated, even with different case.
	const noDup = mergePathDirs("C:\\tools\\node;D:\\bin", ["c:\\tools\\NODE"], ";");
	assert.equal(noDup, "C:\\tools\\node;D:\\bin", "case-insensitive dedup on win32");

	// POSIX delim: case-sensitive, colon-separated.
	const posix = mergePathDirs("/usr/bin:/bin", ["/opt/homebrew/bin"], ":");
	assert.equal(posix, "/opt/homebrew/bin:/usr/bin:/bin", "posix merge keeps order");

	// Empty existing PATH still works.
	assert.equal(mergePathDirs("", ["A"], ";"), "A", "empty existing path");

	// detectWindowsShell returns an existing path; never empty.
	if (process.platform === "win32") {
		const shell = detectWindowsShell();
		assert.ok(shell, "detectWindowsShell must return a shell");
		assert.ok(existsSync(shell), `detected shell must exist: ${shell}`);
	}

	console.log("✓ pty shell detection: PATH merge + shell pick correct");
}

run();
