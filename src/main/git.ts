import { ipcMain, shell } from "electron";
import { execFile, type ExecFileException } from "node:child_process";
import { relative, join } from "node:path";
import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import type {
	JsonAgentSessionEvent,
	RpcClient,
} from "@earendil-works/pi-coding-agent";
import { resolveWithinRoot } from "./fs-path";
import { parsePorcelain } from "./git-status";
import { extractAssistantText } from "./git-msg";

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

/** Probe cache for editor/gh CLI availability (30s TTL). */
const probeCache = new Map<string, { ok: boolean; at: number }>();

/**
 * Run git with a hard timeout so a hung child (network, locked index) can
 * never leave the renderer's IPC promise pending forever. Failures surface
 * as `{ ok: false }` — the UI degrades silently.
 */
function runGit(
	args: string[],
	timeoutMs = 15_000,
): Promise<{ ok: true; stdout: string } | { ok: false; error: string }> {
	return new Promise((res) => {
		if (!root) return res({ ok: false as const, error: "No project loaded" });
		execFile(
			"git",
			args,
			{ cwd: root, maxBuffer: 10 * 1024 * 1024, timeout: timeoutMs },
			(err, stdout) => {
				if (err)
					return res({ ok: false as const, error: err.message || String(err) });
				res({ ok: true as const, stdout: stdout.toString() });
			},
		);
	});
}

export function registerGitIpc(getClient: () => RpcClient | null): void {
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
					{ cwd: root, maxBuffer: 10 * 1024 * 1024, timeout: 15_000 },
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
					{ cwd: repo, maxBuffer: 10 * 1024 * 1024, timeout: 15_000 },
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
							{ cwd: repo, timeout: 15_000 },
							(statusErr: Error | null, statusOut: string) => {
								if (statusErr || !statusOut.startsWith("??")) {
									return res({ ok: true as const, diff: "" });
								}
								execFile(
									"git",
									["diff", "--no-index", "--no-color", empty, rel],
									{
										cwd: repo,
										maxBuffer: 10 * 1024 * 1024,
										timeout: 15_000,
									},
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

	ipcMain.handle("git:info", async () => {
		// Status, branch, upstream and remote are independent — one round trip
		// instead of four sequential spawns (ahead depends on upstream only).
		const [status, branchRes, upRes, remoteRes] = await Promise.all([
			runGit(["status", "--porcelain", "-z"]),
			runGit(["rev-parse", "--abbrev-ref", "HEAD"]),
			runGit(["rev-parse", "--abbrev-ref", "@{u}"]),
			runGit(["remote"]),
		]);
		if (!status.ok) {
			return {
				ok: false as const,
				isRepo: false,
				branch: null,
				upstream: null,
				ahead: 0,
				changes: 0,
				hasRemote: false,
				error: "Not a git repository",
			};
		}
		const changes = Object.keys(parsePorcelain(status.stdout)).length;
		const raw = branchRes.ok ? branchRes.stdout.trim() : "";
		const branch = raw && raw !== "HEAD" ? raw : null;
		const upstream = upRes.ok ? upRes.stdout.trim() : null;
		let ahead = 0;
		if (upstream) {
			const aheadRes = await runGit(["rev-list", "--count", "@{u}..HEAD"]);
			if (aheadRes.ok) ahead = parseInt(aheadRes.stdout.trim(), 10) || 0;
		}
		const hasRemote = remoteRes.ok && remoteRes.stdout.trim().length > 0;
		return {
			ok: true as const,
			isRepo: true,
			branch,
			upstream,
			ahead,
			changes,
			hasRemote,
		};
	});

	ipcMain.handle(
		"git:run",
		(_e, action: string, payload?: { message?: string; name?: string }) => {
			switch (action) {
				case "commit": {
					const message = payload?.message ?? "";
					if (!message.trim())
						return Promise.resolve({
							ok: false as const,
							error: "Commit message is empty",
						});
					return (async () => {
						const add = await runGit(["add", "-A"]);
						if (!add.ok) return add;
						return runGit(["commit", "-m", message]);
					})();
				}
				case "push":
					// Network ops get a longer leash than local status/diff.
					return runGit(["push"], 120_000);
				case "pull":
					return runGit(["pull"], 120_000);
				case "checkout-branch": {
					const name = payload?.name ?? "";
					if (!name.trim())
						return Promise.resolve({
							ok: false as const,
							error: "Branch name is empty",
						});
					return runGit(["checkout", "-b", name]);
				}
				default:
					return Promise.resolve({
						ok: false as const,
						error: `Unknown action: ${action}`,
					});
			}
		},
	);

	ipcMain.handle("git:commitMessage", async () => {
		const client = getClient();
		if (!client) return { ok: false as const, error: "Engine not connected" };
		const staged = await runGit(["diff", "--cached"]);
		let diff = staged.ok ? staged.stdout : "";
		if (!diff.trim()) {
			const unstaged = await runGit(["diff"]);
			diff = unstaged.ok ? unstaged.stdout : "";
		}
		if (!diff.trim())
			return {
				ok: false as const,
				error: "No staged or unstaged changes to summarize",
			};
		const truncated =
			diff.length > 8192 ? `${diff.slice(0, 8192)}\n…(truncated)` : diff;
		const events = await client
			.promptAndWait(
				"根据下面的 git diff 生成一条 conventional commit 消息：" +
					"feat:/fix:/refactor:/chore:/docs:/test: 开头，可选 scope，正文一行" +
					"摘要（50 字符内）。只输出消息本身，不要解释、不要代码块、不要使用任何工具。\n\n" +
					truncated,
				undefined,
				120_000,
			)
			.catch(() => null as JsonAgentSessionEvent[] | null);
		const message = events ? extractAssistantText(events) : null;
		if (!message?.trim())
			return {
				ok: false as const,
				error: "Failed to generate commit message",
			};
		return { ok: true as const, message: message.trim() };
	});

	ipcMain.handle("git:openPr", async () => {
		const status = await runGit(["status", "--porcelain", "-z"]);
		if (status.ok && Object.keys(parsePorcelain(status.stdout)).length > 0) {
			return { ok: false as const, error: "Commit local changes first" };
		}
		return new Promise((res) => {
			if (!root) return res({ ok: false as const, error: "No project loaded" });
			execFile(
				"gh",
				["pr", "create", "--fill"],
				{ cwd: root, timeout: 60_000, maxBuffer: 4 * 1024 * 1024 },
				(err, stdout) => {
					if (err)
						return res({
							ok: false as const,
							error: err.message || String(err),
						});
					const url = stdout
						.trim()
						.split("\n")
						.find((l) => l.startsWith("https://"));
					if (url) void shell.openExternal(url);
					res({ ok: true as const, url: url ?? null });
				},
			);
		});
	});

	ipcMain.handle(
		"shell:probe",
		(_e, cmd: string) =>
			new Promise<{ ok: boolean }>((res) => {
				if (!["code", "cursor", "gh"].includes(cmd)) return res({ ok: false });
				const cached = probeCache.get(cmd);
				if (cached && Date.now() - cached.at < 30_000)
					return res({ ok: cached.ok });
				execFile(
					cmd,
					["--version"],
					{
						shell: process.platform === "win32",
						timeout: 5_000,
					},
					(err) => {
						const ok = !err;
						probeCache.set(cmd, { ok, at: Date.now() });
						res({ ok });
					},
				);
			}),
	);

	ipcMain.handle(
		"shell:openEditor",
		(_e, editor: string, cwd: string) =>
			new Promise<{ ok: boolean; error?: string }>((res) => {
				if (!["code", "cursor"].includes(editor))
					return res({ ok: false, error: "Unknown editor" });
				execFile(
					editor,
					[cwd],
					{ shell: process.platform === "win32", timeout: 10_000 },
					(err) => {
						res(err ? { ok: false, error: err.message } : { ok: true });
					},
				);
			}),
	);
}
