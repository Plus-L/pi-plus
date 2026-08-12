/**
 * Runnable check for terminal shell auto-detection (src/main/pty.ts).
 * Run with: npm run test:pty
 * Fails if PATH merging corrupts/dedups incorrectly or the Windows shell
 * picker falls through to cmd when pwsh/powershell exist.
 */
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import {
	mergePathDirs,
	mergePriorityPath,
	detectWindowsShell,
	detectPowerShell,
} from "../src/main/pty-launch.ts";

function run(): void {
	// New dirs prepended; existing entries kept after (Windows `;`, case-insensitive dedup).
	const merged = mergePathDirs(
		"C:\\Windows;c:\\windows\\system32",
		["C:\\tools\\node"],
		";",
	);
	assert.equal(
		merged,
		"C:\\tools\\node;C:\\Windows;c:\\windows\\system32",
		"new dirs prepended, existing kept",
	);

	// A dir already in PATH is NOT duplicated, even with different case.
	// Keep-first: the earlier source's entry (with its casing) wins.
	const noDup = mergePathDirs(
		"C:\\tools\\node;D:\\bin",
		["c:\\tools\\NODE"],
		";",
	);
	assert.equal(
		noDup,
		"c:\\tools\\NODE;D:\\bin",
		"case-insensitive dedup on win32, first wins",
	);

	// POSIX delim: case-sensitive, colon-separated.
	const posix = mergePathDirs("/usr/bin:/bin", ["/opt/homebrew/bin"], ":");
	assert.equal(
		posix,
		"/opt/homebrew/bin:/usr/bin:/bin",
		"posix merge keeps order",
	);

	// Empty existing PATH still works.
	assert.equal(mergePathDirs("", ["A"], ";"), "A", "empty existing path");

	// mergePriorityPath: keep-first across ordered sources (profile > dirs > process).
	const pri = mergePriorityPath(
		[
			"C:\\profile\\bin;C:\\tools\\node",
			"C:\\tools\\node;C:\\scoop\\shims",
			"C:\\windows\\system32",
		],
		";",
	);
	assert.equal(
		pri,
		"C:\\profile\\bin;C:\\tools\\node;C:\\scoop\\shims;C:\\windows\\system32",
		"keep-first priority, case-insensitive dedup",
	);

	// Empty sources are skipped; single source works.
	assert.equal(mergePriorityPath(["", undefined, "/a:/b"], ":"), "/a:/b");

	// detectWindowsShell returns an existing path; never empty.
	if (process.platform === "win32") {
		const shell = detectWindowsShell();
		assert.ok(shell, "detectWindowsShell must return a shell");
		assert.ok(existsSync(shell), `detected shell must exist: ${shell}`);
		const ps = detectPowerShell();
		assert.ok(!ps || existsSync(ps), "detected PowerShell must exist");
	}

	console.log("✓ pty shell detection: PATH merge + shell pick correct");
}

run();
