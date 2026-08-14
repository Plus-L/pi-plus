import { join, dirname, basename, isAbsolute } from "node:path";
import { existsSync } from "node:fs";
import { rm, unlink } from "node:fs/promises";
import { getAgentDir } from "@earendil-works/pi-coding-agent";

// Session / project deletion primitives (no Electron — unit-testable).
//
// Sessions are plain `<id>.jsonl` files inside a per-cwd project directory
// under <agentDir>/sessions. pi has no delete RPC, so deletion is a file op.
// The project dir derives from cwd with pi's own encoding (session-manager's
// getDefaultSessionDirPath); we re-derive it here and validate the result
// before touching the filesystem, so a malformed cwd can never escape the
// sessions root.

/** <agentDir>/sessions — pi's session storage root (config.getSessionsDir). */
export function getSessionsRoot(): string {
	return join(getAgentDir(), "sessions");
}

/** Map a cwd to its project dir exactly as pi's SessionManager does. */
export function projectDirForCwd(cwd: string, sessionsRoot: string): string {
	const safe = `--${cwd.replace(/^[/\\]/, "").replace(/[/\\:]/g, "-")}--`;
	return join(sessionsRoot, safe);
}

/**
 * Pick a spawn-cwd that currently exists. `child_process.spawn` throws ENOENT
 * (uv_spawn fails) when the requested cwd is not a real directory — even when
 * the `node` binary resolves — so the agent engine must never spawn with a
 * stale/moved working dir. Returns the requested cwd if it exists, else the
 * previous known-good cwd, else `fallback`. Pure + injectable for tests.
 */
export function resolveSpawnCwd(
	cwd: string | null | undefined,
	prevCwd: string | null | undefined,
	fallback: string,
): string {
	if (cwd && existsSync(cwd)) return cwd;
	if (prevCwd && existsSync(prevCwd)) return prevCwd;
	return fallback;
}

/** True if `dir` is a project dir directly under the sessions root. */
export function isProjectDir(dir: string, sessionsRoot: string): boolean {
	if (dirname(dir) !== sessionsRoot) return false;
	const name = basename(dir);
	return name.startsWith("--") && name.endsWith("--");
}

/** A session file path that passes the containment guard. */
export function isValidSessionPath(
	path: string,
	sessionsRoot: string,
): boolean {
	// Must be <sessionsRoot>/<project>/<file>.jsonl, and absolute so a relative
	// or dot-joined path can't sneak past the root check.
	if (!isAbsolute(path)) return false;
	const dir = dirname(path);
	return (
		dirname(dir) === sessionsRoot &&
		isProjectDir(dir, sessionsRoot) &&
		basename(path).endsWith(".jsonl")
	);
}

/** Delete a single session file. Guarded to the sessions root only. Async —
 *  deletions must never block the main process (rmSync on a big project dir
 *  would freeze the UI for a moment). */
export async function deleteSessionFile(
	path: string,
	sessionsRoot = getSessionsRoot(),
): Promise<{ ok: boolean; error?: string }> {
	try {
		if (!isValidSessionPath(path, sessionsRoot))
			return {
				ok: false,
				error: "Refusing to delete outside the session store",
			};
		await unlink(path);
		return { ok: true };
	} catch (err) {
		return {
			ok: false,
			error: err instanceof Error ? err.message : String(err),
		};
	}
}

/** Delete a whole project dir (all sessions for a cwd). */
export async function deleteProjectDir(
	cwd: string,
	sessionsRoot = getSessionsRoot(),
): Promise<{ ok: boolean; error?: string }> {
	try {
		const dir = projectDirForCwd(cwd, sessionsRoot);
		if (!isProjectDir(dir, sessionsRoot))
			return { ok: false, error: "Invalid project dir" };
		await rm(dir, { recursive: true, force: true });
		return { ok: true };
	} catch (err) {
		return {
			ok: false,
			error: err instanceof Error ? err.message : String(err),
		};
	}
}
