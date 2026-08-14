import { spawn, type IPty } from "node-pty";
import { type BrowserWindow, ipcMain } from "electron";
import { resolveTerminalEnv } from "./pty-launch";

/**
 * Interactive PTY terminal manager.
 *
 * A single shared shell session is spawned in the agent's cwd. Output streams
 * to the renderer over `pty:data`; the renderer sends input/resize via
 * `pty:input` / `pty:resize`. On Windows this uses ConPTY (node-pty's
 * WindowsTerminal), on POSIX a real pty.
 *
 * Shell resolution + PATH augmentation live in `pty-launch.ts` (electron-free,
 * unit-tested by `test_pty.ts`).
 *
 * ponytail: one shared session per app run (not per-tab). Per-tab sessions
 * would need a session map keyed by id — add when multi-terminal matters.
 */

let pty: IPty | null = null;
let win: BrowserWindow | null = null;

function send(channel: string, ...args: unknown[]): void {
	if (win && !win.isDestroyed()) win.webContents.send(channel, ...args);
}

/** Spawn (or re-spawn) the interactive shell in `cwd`. Env is resolved
 * asynchronously (shell profile PATH probing, cached after first success). */
export async function spawnTerminal(
	cwd: string,
): Promise<{ ok: boolean; error?: string }> {
	try {
		const prev = pty;
		if (prev) {
			try {
				prev.kill();
			} catch {
				/* already dead */
			}
			pty = null;
		}
		const { shell, env } = await resolveTerminalEnv();
		const term = spawn(shell, [], {
			name: "xterm-256color",
			cols: 90,
			rows: 28,
			cwd,
			env,
		});
		// The old pty's onExit fires asynchronously after kill(); it must not
		// clear the freshly spawned session's reference (that would make the
		// terminal read-only and orphan the old shell). Only the CURRENT pty
		// may null the module reference.
		term.onData((data) => send("pty:data", data));
		term.onExit(({ exitCode }) => {
			send("pty:exit", exitCode);
			if (pty === term) pty = null;
		});
		pty = term;
		send("pty:started", true);
		return { ok: true };
	} catch (e) {
		return {
			ok: false,
			error: e instanceof Error ? e.message : String(e),
		};
	}
}

export function writeTerminal(data: string): void {
	if (!pty) return;
	// node-pty throws synchronously when the process has already exited; the
	// input channel is fire-and-forget, so a dead pty must never crash main.
	try {
		pty.write(data);
	} catch {
		/* pty already dead — drop input */
	}
}

export function resizeTerminal(cols: number, rows: number): void {
	if (!pty) return;
	try {
		pty.resize(Math.max(2, Math.floor(cols)), Math.max(2, Math.floor(rows)));
	} catch {
		/* ignore */
	}
}

export function killTerminal(): void {
	if (pty) {
		try {
			pty.kill();
		} catch {
			/* ignore */
		}
		pty = null;
	}
}

export function setPtyWindow(w: BrowserWindow | null): void {
	win = w;
}

export function registerPtyIpc(): void {
	ipcMain.handle("pty:spawn", (_e, cwd: string) => spawnTerminal(cwd));
	ipcMain.on("pty:input", (_e, data: string) => writeTerminal(data));
	ipcMain.on("pty:resize", (_e, cols: number, rows: number) =>
		resizeTerminal(cols, rows),
	);
	ipcMain.on("pty:kill", () => killTerminal());
}
