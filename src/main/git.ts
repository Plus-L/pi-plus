import { ipcMain } from "electron";
import { execFile } from "node:child_process";
import { relative } from "node:path";
import { resolveWithinRoot } from "./fs-path";
import { parsePorcelain } from "./git-status";

/**
 * Real `git diff` for the Diff surface.
 *
 * Diffs are computed against HEAD in the agent's cwd. A path is resolved
 * inside the root (same traversal guard as fs) so the renderer can't ask for
 * an arbitrary file's diff. Runs `git` as a child process per request.
 *
 * ponytail: per-request `git diff` spawn; no persistent git daemon. Fast
 * enough for per-file diffs — add caching if the panel starts diffing many
 * files at once.
 */

let root: string | null = null;

export function setGitRoot(cwd: string | null): void {
	root = cwd;
}

export function registerGitIpc(): void {
	ipcMain.handle("git:setRoot", (_e, cwd: string) => {
		setGitRoot(cwd);
		return { ok: true as const };
	});

	ipcMain.handle(
		"git:status",
		() =>
			new Promise<{
				ok: boolean;
				status?: Record<string, string>;
				error?: string;
			}>((res) => {
				if (!root)
					return res({ ok: false as const, error: "No project loaded" });
				execFile(
					"git",
					["status", "--porcelain", "-z"],
					{ cwd: root, maxBuffer: 10 * 1024 * 1024 },
					(err, stdout) => {
						if (err)
							return res({ ok: false as const, error: "Not a git repo" });
						res({ ok: true as const, status: parsePorcelain(stdout) });
					},
				);
			}),
	);

	ipcMain.handle(
		"git:diffFile",
		(_e, p: string) =>
			new Promise((res) => {
				const abs = resolveWithinRoot(root ?? "", p);
				if (!root || !abs)
					return res({ ok: false as const, error: "Path outside project" });
				execFile(
					"git",
					["diff", "--no-color", "--", relative(root, abs)],
					{ cwd: root, maxBuffer: 10 * 1024 * 1024 },
					(err, stdout) => {
						if (err) {
							// Not a git repo or no HEAD yet.
							return res({
								ok: false as const,
								error: err.message || String(err),
							});
						}
						res({ ok: true as const, diff: stdout });
					},
				);
			}),
	);
}
