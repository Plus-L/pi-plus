/**
 * Pure shell-launch resolution for the terminal (no electron imports, so
 * `test_pty.ts` can run it under the node runner).
 *
 * Shell auto-detection (t3code-aligned): on Windows prefer PowerShell 7
 * (pwsh) > Windows PowerShell > cmd, and augment PATH with common CLI dirs
 * (npm, nodejs, volta, pnpm, bun, scoop) so tools like node/git are on the
 * terminal's PATH even when launched outside a configured shell.
 */
import { existsSync } from "node:fs";
import { join } from "node:path";

/** Windows CLI dirs that commonly hold node/git/pnpm but may be absent from PATH. */
export function windowsCliDirs(): string[] {
	const dirs: string[] = [];
	const env = process.env;
	if (env.APPDATA) dirs.push(join(env.APPDATA, "npm"));
	if (env.LOCALAPPDATA) {
		dirs.push(
			join(env.LOCALAPPDATA, "Programs", "nodejs"),
			join(env.LOCALAPPDATA, "Volta", "bin"),
			join(env.LOCALAPPDATA, "pnpm"),
		);
	}
	if (env.USERPROFILE) {
		dirs.push(join(env.USERPROFILE, ".bun", "bin"), join(env.USERPROFILE, "scoop", "shims"));
	}
	return dirs;
}

/** Windows shell: pwsh > powershell > cmd, first one that exists. */
export function detectWindowsShell(): string {
	const candidates = [
		process.env.ProgramFiles
			? join(process.env.ProgramFiles, "PowerShell", "7", "pwsh.exe")
			: "pwsh.exe",
		join(process.env.windir ?? "C:\\Windows", "System32", "WindowsPowerShell", "v1.0", "powershell.exe"),
		join(process.env.windir ?? "C:\\Windows", "System32", "cmd.exe"),
	];
	return candidates.find((c) => existsSync(c)) ?? process.env.ComSpec ?? "cmd.exe";
}

/**
 * Merge known CLI dirs ahead of the existing PATH (case-insensitive dedup on
 * Windows). Delimiter is `;` on Windows, `:` on POSIX.
 */
export function mergePathDirs(existing: string, dirs: string[], delim: string): string {
	const lower = (p: string) => (delim === ";" ? p.toLowerCase() : p);
	const seen = new Set(existing.split(delim).filter(Boolean).map(lower));
	const merged = [
		...dirs.filter((p) => {
			const k = lower(p);
			if (seen.has(k)) return false;
			seen.add(k);
			return true;
		}),
		...existing.split(delim).filter(Boolean),
	];
	return merged.join(delim);
}

/** Resolve the shell + augmented env for the current platform. */
export function terminalLaunch(): { shell: string; env: NodeJS.ProcessEnv } {
	if (process.platform === "win32") {
		const shell = detectWindowsShell();
		const env = { ...process.env };
		// Prepend known CLI dirs to PATH (dedup, keep existing entries).
		env.PATH = mergePathDirs(env.PATH ?? "", windowsCliDirs(), ";");
		return { shell, env };
	}
	return {
		shell: process.env.SHELL || "/bin/bash",
		env: { ...process.env, TERM: "xterm-256color" },
	};
}
