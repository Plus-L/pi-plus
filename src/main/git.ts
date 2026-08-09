import { ipcMain } from "electron";
import { execFile, type ExecFileException } from "node:child_process";
import { relative, join } from "node:path";
import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolveWithinRoot } from "./fs-path";
import { parsePorcelain } from "./git-status";

/**
 * Real `git diff` for the Diff surface.
 *
 * Diffs are computed against HEAD in the agent's cwd. A path is resolved
 * inside the root (same traversal guard as fs) so the renderer can't ask for
 * an arbitrary file's diff. Runs `git` as a child process per request.
 *
 * Untracked files have no HEAD diff; they fall back to `git diff --no-index`
 * against a stable empty temp file (git for Windows can't open /dev/null as
 * a diff path), so new files render as all-additions. The temp path is
 * rewritten to `dev/null` in the output for clean headers.
 *
 * ponytail: per-request `git diff` spawn; no persistent git daemon. Fast
 * enough for per-file diffs — add caching if the panel starts diffing many
 * files at once.
 */

let root: string | null = null;

// Lazily-created empty file used as the "nothing" side of --no-index.
let emptyFile: string | null = null;
function emptySide(): string | null {
	if (emptyFile) return emptyFile;
	try {
		emptyFile = join(tmpdir(), "pi-plus-empty-diff");
		writeFileSync(emptyFile, "");
		return emptyFile;
	} catch {
		return null;
	}
}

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
				const repo = root; // narrowed local for use inside callbacks
				const rel = relative(repo, abs);
				execFile(
					"git",
					["diff", "--no-color", "--", rel],
					{ cwd: repo, maxBuffer: 10 * 1024 * 1024 },
					(err, stdout) => {
						if (err) {
							// Not a git repo or no HEAD yet.
							return res({
								ok: false as const,
								error: err.message || String(err),
							});
						}
						if (stdout.trim()) return res({ ok: true as const, diff: stdout });
						// Empty diff: the file may be untracked (no HEAD side). Diff it
						// against an empty file so it renders as all-additions.
						const empty = emptySide();
						if (!empty) return res({ ok: true as const, diff: "" });
						execFile(
							"git",
							["status", "--porcelain", "--", rel],
							{ cwd: repo },
							(statusErr: Error | null, statusOut: string) => {
								if (statusErr || !statusOut.startsWith("??")) {
									return res({ ok: true as const, diff: "" });
								}
								execFile(
									"git",
									["diff", "--no-index", "--no-color", empty, rel],
									{ cwd: repo, maxBuffer: 10 * 1024 * 1024 },
									(
										noIndexErr: ExecFileException | null,
										noIndexOut: string,
									) => {
										// --no-index exits 1 when the files differ.
										const diffed =
											(!noIndexErr || noIndexErr.code === 1) && noIndexOut;
										res({
											ok: true as const,
											diff: diffed
												? noIndexOut.replaceAll(empty, "dev/null")
												: "",
										});
									},
								);
							},
						);
					},
				);
			}),
	);
}
