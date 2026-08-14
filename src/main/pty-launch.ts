/**
 * Pure shell-launch resolution for the terminal (no electron imports, so
 * `test_pty.ts` can run it under the node runner).
 *
 * t3code-aligned auto-detection: instead of launching the terminal with the
 * GUI process env, capture the user's real interactive environment first:
 *  - Windows: probe pwsh/powershell (with and without profile) for the real
 *    PATH, then merge [profile PATH, known CLI dirs, no-profile PATH,
 *    process PATH] keep-first.
 *  - POSIX: run the login shell with `-ilc` and extract PATH, then merge
 *    [login PATH, process PATH].
 * Probes are time-boxed and silently degrade to the plain process env on
 * failure, so a slow/corrupt profile can never block the terminal.
 */
import { existsSync } from "node:fs";
import { spawn, type ChildProcess } from "node:child_process";
import { join } from "node:path";

const PROBE_TIMEOUT_MS = 2500;
const LOGIN_PROBE_TIMEOUT_MS = 4000;
const PATH_START = "__PI_PATH_START__";
const PATH_END = "__PI_PATH_END__";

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
		dirs.push(
			join(env.USERPROFILE, ".bun", "bin"),
			join(env.USERPROFILE, "scoop", "shims"),
		);
	}
	return dirs;
}

/** Windows shell: pwsh > powershell > cmd, first one that exists. */
export function detectWindowsShell(): string {
	const candidates = [
		process.env.ProgramFiles
			? join(process.env.ProgramFiles, "PowerShell", "7", "pwsh.exe")
			: "pwsh.exe",
		join(
			process.env.windir ?? "C:\\Windows",
			"System32",
			"WindowsPowerShell",
			"v1.0",
			"powershell.exe",
		),
		join(process.env.windir ?? "C:\\Windows", "System32", "cmd.exe"),
	];
	return (
		candidates.find((c) => existsSync(c)) ?? process.env.ComSpec ?? "cmd.exe"
	);
}

/** First existing PowerShell (pwsh preferred) — the probe interpreter. */
export function detectPowerShell(): string | null {
	const candidates = [
		process.env.ProgramFiles
			? join(process.env.ProgramFiles, "PowerShell", "7", "pwsh.exe")
			: "pwsh.exe",
		join(
			process.env.windir ?? "C:\\Windows",
			"System32",
			"WindowsPowerShell",
			"v1.0",
			"powershell.exe",
		),
	];
	return candidates.find((c) => existsSync(c)) ?? null;
}

/**
 * Keep-first merge across ordered PATH sources (case-insensitive dedup when
 * `delim` is `;` = Windows). Empty/undefined sources are skipped.
 */
export function mergePriorityPath(
	values: Array<string | undefined>,
	delim: string,
): string {
	const seen = new Set<string>();
	const out: string[] = [];
	for (const v of values) {
		if (!v) continue;
		for (const entry of v.split(delim)) {
			const t = entry.trim();
			if (!t) continue;
			const key = delim === ";" ? t.toLowerCase() : t;
			if (seen.has(key)) continue;
			seen.add(key);
			out.push(t);
		}
	}
	return out.join(delim);
}

/**
 * Merge known CLI dirs ahead of the existing PATH (case-insensitive dedup on
 * Windows). Delimiter is `;` on Windows, `:` on POSIX.
 */
export function mergePathDirs(
	existing: string,
	dirs: string[],
	delim: string,
): string {
	return mergePriorityPath([dirs.join(delim), existing], delim);
}

/** Extract the PATH between the marker lines (profile noise is discarded). */
function extractMarkedPath(output: string): string {
	const start = output.indexOf(PATH_START);
	if (start === -1) return "";
	const valueStart = start + PATH_START.length;
	const end = output.indexOf(PATH_END, valueStart);
	if (end === -1) return "";
	return output
		.slice(valueStart, end)
		.replace(/^\r?\n/, "")
		.replace(/\r?\n$/, "")
		.trim();
}

/** Run a probe with a hard timeout; any failure → "". */
function runProbe(
	command: string,
	args: string[],
	timeoutMs: number,
): Promise<string> {
	return new Promise((resolve) => {
		let child: ChildProcess;
		try {
			child = spawn(command, args, {
				stdio: ["ignore", "pipe", "ignore"],
				windowsHide: true,
			});
		} catch {
			resolve("");
			return;
		}
		let out = "";
		const timer = setTimeout(() => {
			try {
				child.kill();
			} catch {
				/* already gone */
			}
		}, timeoutMs);
		child.stdout?.on("data", (d: Buffer) => {
			out += d.toString("utf8");
			if (out.length > 128 * 1024) {
				try {
					child.kill();
				} catch {
					/* already gone */
				}
			}
		});
		child.on("error", () => {
			clearTimeout(timer);
			resolve("");
		});
		child.on("close", () => {
			clearTimeout(timer);
			resolve(out);
		});
	});
}

/** Windows: read $env:PATH from PowerShell, optionally loading the profile. */
export async function probeWindowsPath(loadProfile: boolean): Promise<string> {
	const shell = detectPowerShell();
	if (!shell) return "";
	const args = [
		"-NoLogo",
		...(loadProfile ? [] : ["-NoProfile"]),
		"-NonInteractive",
		"-Command",
		`[Console]::OutputEncoding=[Text.Encoding]::UTF8; Write-Output '${PATH_START}'; Write-Output $env:PATH; Write-Output '${PATH_END}'`,
	];
	return extractMarkedPath(await runProbe(shell, args, PROBE_TIMEOUT_MS));
}

/** POSIX: read PATH from a login shell (`-ilc`), discarding profile noise. */
export async function probeLoginPath(shell: string): Promise<string> {
	const command = `echo '${PATH_START}'; printf %s "$PATH"; echo '${PATH_END}'`;
	const out = await runProbe(shell, ["-ilc", command], LOGIN_PROBE_TIMEOUT_MS);
	return extractMarkedPath(out);
}

let cached: { shell: string; env: NodeJS.ProcessEnv } | null = null;
let inflight: Promise<{ shell: string; env: NodeJS.ProcessEnv }> | null = null;

/** Resolve shell + env once (probed), cached for the app run. Concurrent
 *  callers share the in-flight probe (single-flight) instead of each running
 *  the whole shell-profile probing stack; the probe promise is released when
 *  it settles, so a (theoretical) failure retries instead of sticking. */
export function resolveTerminalEnv(): Promise<{
	shell: string;
	env: NodeJS.ProcessEnv;
}> {
	if (cached) return Promise.resolve(cached);
	if (!inflight) {
		inflight = (async (): Promise<{ shell: string; env: NodeJS.ProcessEnv }> => {
			const env = { ...process.env };
			env.TERM = "xterm-256color";
			let shell: string;
			if (process.platform === "win32") {
				shell = detectWindowsShell();
				const [profile, noProfile] = await Promise.all([
					probeWindowsPath(true),
					probeWindowsPath(false),
				]);
				env.PATH = mergePriorityPath(
					[profile, windowsCliDirs().join(";"), noProfile, env.PATH ?? ""],
					";",
				);
			} else {
				shell = process.env.SHELL || "/bin/bash";
				env.PATH = mergePriorityPath(
					[await probeLoginPath(shell), env.PATH ?? ""],
					":",
				);
			}
			cached = { shell, env };
			return cached;
		})().finally(() => {
			inflight = null;
		});
	}
	return inflight;
}
