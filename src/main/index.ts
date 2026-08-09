import { app, BrowserWindow, dialog, ipcMain, shell } from "electron";
import { join, dirname, basename } from "node:path";
import { fileURLToPath } from "node:url";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { RpcClient, SessionManager } from "@earendil-works/pi-coding-agent";
import type { ThinkingLevel } from "@earendil-works/pi-agent-core";
import {
	registerPtyIpc,
	setPtyWindow,
	spawnTerminal,
	killTerminal,
} from "./pty";
import { registerFsIpc, setFsRoot } from "./fs";
import { registerGitIpc, setGitRoot } from "./git";
import { registerBrowserIpc } from "./browser";
import { resolveTerminalEnv } from "./pty-launch";

const __dirname = fileURLToPath(new URL(".", import.meta.url));

let mainWindow: BrowserWindow | null = null;
let client: RpcClient | null = null;
let agentCwd: string | null = null;

function createWindow(): void {
	mainWindow = new BrowserWindow({
		width: 1200,
		height: 800,
		minWidth: 800,
		minHeight: 600,
		show: false,
		// Frameless: renderer draws its own title bar (design-taste-frontend).
		frame: false,
		webPreferences: {
			preload: join(__dirname, "../preload/index.cjs"),
			contextIsolation: true,
			nodeIntegration: false,
			sandbox: false,
			// Browser surface embeds the app-under-development in a <webview>.
			webviewTag: true,
		},
	});

	mainWindow.on("ready-to-show", () => mainWindow?.show());

	mainWindow.on("closed", () => {
		mainWindow = null;
	});

	// Forward renderer console + errors to stdout so crashes are diagnosable.
	mainWindow.webContents.on(
		"console-message",
		(_e, level, message, line, sourceId) => {
			console.log(`[renderer:${level}] ${message} (${sourceId}:${line})`);
		},
	);
	mainWindow.webContents.on("render-process-gone", (_e, details) => {
		console.log(`[renderer-gone] ${details.reason}`);
	});

	// dev server vs packaged file
	if (process.env["ELECTRON_RENDERER_URL"]) {
		mainWindow.loadURL(process.env["ELECTRON_RENDERER_URL"]);
	} else {
		mainWindow.loadFile(join(__dirname, "../renderer/index.html"));
	}

	// Headless smoke mode: verify boot, then quit.
	if (process.env.PI_SMOKE) {
		mainWindow.webContents.once("did-finish-load", () => {
			console.log("[smoke] renderer loaded");
			setTimeout(() => app.exit(0), 500);
		});
	}
}

/** Forward every agent session event to the renderer. */
function relayEvents(): void {
	if (!client) return;
	client.onEvent((event) => {
		if (!mainWindow || mainWindow.isDestroyed()) return;
		mainWindow.webContents.send("pi:event", event);
	});
}

async function startAgent(cwd: string): Promise<void> {
	agentCwd = cwd;
	if (client) {
		await client.stop();
	}
	// Resolve the installed pi CLI so RpcClient spawns the child correctly;
	// dist/index.js -> parent -> package root -> dist/cli.js.
	const indexUrl = import.meta.resolve("@earendil-works/pi-coding-agent");
	const pkgRoot = dirname(dirname(fileURLToPath(indexUrl)));
	const cliPath = join(pkgRoot, "dist/cli.js");
	client = new RpcClient({ cwd, cliPath });
	await client.start();
	relayEvents();
	// Terminal / files / git all operate relative to the agent's cwd.
	setFsRoot(cwd);
	setGitRoot(cwd);
	spawnTerminal(cwd);
	// Warm the terminal env probe cache (shell profile PATH) in the
	// background so the first terminal open doesn't wait on it.
	void resolveTerminalEnv().catch(() => undefined);
}

function teardown(): void {
	const c = client;
	client = null;
	killTerminal();
	if (c) void c.stop();
}

/** List historical sessions for the current project. Sessions live as
 * `<sessionId>.jsonl` files next to the current session file (the directory
 * encodes the cwd). Header lines carry name/createdAt when present.
 */
async function listSessions(): Promise<
	Array<{ path: string; name: string; updatedAt: number }>
> {
	const dir = await sessionDirOf(client);
	if (!dir) return [];
	let files: string[];
	try {
		files = readdirSync(dir).filter((f) => f.endsWith(".jsonl"));
	} catch {
		return [];
	}
	return files
		.map((f) => {
			const path = join(dir, f);
			let name = basename(f, ".jsonl");
			try {
				const stat = statSync(path);
				const firstLine = readFileSync(path, "utf8")
					.split("\n")
					.find((l) => l.trim());
				if (firstLine) {
					const parsed = JSON.parse(firstLine) as { name?: string };
					if (parsed.name) name = parsed.name;
				}
				return { path, name, updatedAt: stat.mtimeMs };
			} catch {
				return { path, name, updatedAt: 0 };
			}
		})
		.sort((a, b) => b.updatedAt - a.updatedAt);
}

/** List ALL sessions across every project (cwd-encoded dirs), with cwd + count. */
async function listAllSessions(): Promise<
	Array<{
		path: string;
		name: string;
		cwd: string;
		updatedAt: number;
		messageCount: number;
	}>
> {
	try {
		const infos = await SessionManager.listAll();
		return infos.map((s) => ({
			path: s.path,
			name: s.name || s.firstMessage.slice(0, 60) || basename(s.path, ".jsonl"),
			cwd: s.cwd,
			updatedAt: s.modified.getTime(),
			messageCount: s.messageCount,
		}));
	} catch {
		return [];
	}
}

/** Resolve the session directory from the running client's current session file. */
async function sessionDirOf(c: RpcClient | null): Promise<string | null> {
	if (!c) return null;
	try {
		const state = await c.getState();
		return state.sessionFile ? dirname(state.sessionFile) : null;
	} catch {
		return null;
	}
}

/** A slash command the engine knows about (skill / prompt template / extension). */
export interface RpcCommandInfo {
	name: string;
	description: string;
	source: "extension" | "prompt" | "skill";
}

/**
 * Ask the engine for every slash command it can resolve: installed skills
 * (`/skill:<name>`), prompt templates, and extension commands. This is the
 * same source pi's own TUI `/` palette uses (get_commands RPC), so the GUI
 * stays in sync with the engine without scanning the disk.
 */
async function getCommands(): Promise<RpcCommandInfo[]> {
	if (!client) return [];
	try {
		const commands = await client.getCommands();
		return commands.map((c) => ({
			name: c.name,
			description: c.description ?? "",
			source: c.source,
		}));
	} catch {
		return [];
	}
}

app.whenReady().then(() => {
	createWindow();
	setPtyWindow(mainWindow);

	registerPtyIpc();
	registerFsIpc();
	registerGitIpc(() => client);
	registerBrowserIpc();

	ipcMain.handle("pi:start", (_e, cwd: string) => startAgent(cwd));
	ipcMain.handle(
		"pi:getHomeDir",
		() => process.env.HOME ?? process.env.USERPROFILE ?? process.cwd(),
	);
	ipcMain.handle("pi:prompt", (_e, message: string) => client?.prompt(message));
	ipcMain.handle("pi:steer", (_e, message: string) => client?.steer(message));
	ipcMain.handle("pi:followUp", (_e, message: string) =>
		client?.followUp(message),
	);
	ipcMain.handle("pi:abort", () => client?.abort());
	ipcMain.handle("pi:newSession", () => client?.newSession());
	ipcMain.handle("pi:getState", () => client?.getState());
	ipcMain.handle("pi:getMessages", () => client?.getMessages());
	ipcMain.handle("pi:getSessionStats", () => client?.getSessionStats());
	ipcMain.handle("pi:listSessions", () => listSessions());
	ipcMain.handle("pi:listAllSessions", () => listAllSessions());
	ipcMain.handle("pi:switchSession", (_e, sessionPath: string) =>
		client?.switchSession(sessionPath),
	);
	ipcMain.handle("pi:getAvailableModels", () => client?.getAvailableModels());
	ipcMain.handle("pi:setModel", (_e, provider: string, modelId: string) =>
		client?.setModel(provider, modelId),
	);
	ipcMain.handle("pi:getAvailableThinkingLevels", () =>
		client?.getAvailableThinkingLevels(),
	);
	ipcMain.handle("pi:setThinkingLevel", (_e, level: string) =>
		client?.setThinkingLevel(level as ThinkingLevel),
	);
	ipcMain.handle("pi:openPath", (_e, path: string) => shell.openPath(path));
	// System folder picker for the composer's project selector.
	ipcMain.handle("pi:selectDirectory", async () => {
		const opts: Electron.OpenDialogOptions = {
			properties: ["openDirectory", "createDirectory"],
		};
		const result = mainWindow
			? await dialog.showOpenDialog(mainWindow, opts)
			: await dialog.showOpenDialog(opts);
		return result.canceled || result.filePaths.length === 0
			? null
			: result.filePaths[0];
	});
	// Frameless-window controls (renderer custom title bar).
	ipcMain.on("win:minimize", () => mainWindow?.minimize());
	ipcMain.on("win:toggleMaximize", () => {
		if (!mainWindow) return;
		if (mainWindow.isMaximized()) mainWindow.unmaximize();
		else mainWindow.maximize();
	});
	ipcMain.on("win:close", () => mainWindow?.close());
	ipcMain.handle("pi:readFile", (_e, path: string) => {
		try {
			return { ok: true as const, content: readFileSync(path, "utf8") };
		} catch (err) {
			return {
				ok: false as const,
				error: err instanceof Error ? err.message : String(err),
			};
		}
	});
	ipcMain.handle("pi:getCommands", () => getCommands());
	// /reload — no engine reload RPC exists, so re-spawn the agent process.
	// Extensions/skills/prompts load at process start, so this reloads them.
	// ponytail: full process restart (resets in-memory session); a proper
	// runtime `reload` RPC would be cheaper once the engine exposes one.
	ipcMain.handle("pi:reload", () =>
		agentCwd ? startAgent(agentCwd) : Promise.resolve(),
	);

	app.on("activate", () => {
		if (BrowserWindow.getAllWindows().length === 0) createWindow();
	});
});

app.on("window-all-closed", () => {
	teardown();
	if (process.platform !== "darwin") app.quit();
});

app.on("before-quit", teardown);
