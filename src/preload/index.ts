import { contextBridge, ipcRenderer } from "electron";
import type { JsonAgentSessionEvent } from "@earendil-works/pi-coding-agent";
import type { ImageContent } from "@earendil-works/pi-ai";

/**
 * Renderer-facing API. KEEP THIS THE SINGLE IPC GROUND TRUTH.
 * The renderer must not import any pi package directly; everything goes
 * through window.piDock.
 */
const api = {
	start: (tabId: string, cwd: string) =>
		ipcRenderer.invoke("pi:start", tabId, cwd),
	setActiveEngine: (tabId: string) =>
		ipcRenderer.invoke("pi:setActiveEngine", tabId),
	stopEngine: (tabId: string) => ipcRenderer.invoke("pi:stopEngine", tabId),
	pathExists: (p: string) => ipcRenderer.invoke("pi:pathExists", p),
	getHomeDir: () => ipcRenderer.invoke("pi:getHomeDir"),
	prompt: (message: string, images?: ImageContent[]) =>
		ipcRenderer.invoke("pi:prompt", message, images),
	steer: (message: string, images?: ImageContent[]) =>
		ipcRenderer.invoke("pi:steer", message, images),
	followUp: (message: string, images?: ImageContent[]) =>
		ipcRenderer.invoke("pi:followUp", message, images),
	setSteeringMode: (mode: "all" | "one-at-a-time") =>
		ipcRenderer.invoke("pi:setSteeringMode", mode),
	setFollowUpMode: (mode: "all" | "one-at-a-time") =>
		ipcRenderer.invoke("pi:setFollowUpMode", mode),
	// Session branching — render the entry tree + operate on branches.
	getTree: () => ipcRenderer.invoke("pi:getTree"),
	getEntries: () => ipcRenderer.invoke("pi:getEntries"),
	getForkMessages: () => ipcRenderer.invoke("pi:getForkMessages"),
	fork: (entryId: string) => ipcRenderer.invoke("pi:fork", entryId),
	clone: () => ipcRenderer.invoke("pi:clone"),
	// Answer an extension_ui_request (write extension_ui_response to the engine).
	// Payload is opaque here — the typed shape lives in the renderer's env.d.ts.
	respondExtensionUi: (response: Record<string, unknown>) =>
		ipcRenderer.invoke("pi:respondExtensionUi", response),
	abort: () => ipcRenderer.invoke("pi:abort"),
	compact: (instructions?: string) => ipcRenderer.invoke("pi:compact", instructions),
	// Rename the active session (pi setSessionName).
	setSessionName: (name: string) => ipcRenderer.invoke("pi:setSessionName", name),
	// Export the active session to HTML; main opens a save dialog and returns
	// { path } on success or null if the user cancelled.
	exportHtml: () => ipcRenderer.invoke("pi:exportHtml"),
	newSession: () => ipcRenderer.invoke("pi:newSession"),
	getState: () => ipcRenderer.invoke("pi:getState"),
	getMessages: () => ipcRenderer.invoke("pi:getMessages"),
	getSessionStats: () => ipcRenderer.invoke("pi:getSessionStats"),
	getUsageStats: (range: "7d" | "30d" | "all") =>
		ipcRenderer.invoke("pi:getUsageStats", range),
	listSessions: () => ipcRenderer.invoke("pi:listSessions"),
	listAllSessions: () => ipcRenderer.invoke("pi:listAllSessions"),
	deleteSession: (path: string) => ipcRenderer.invoke("pi:deleteSession", path),
	deleteProject: (cwd: string) => ipcRenderer.invoke("pi:deleteProject", cwd),
	switchSession: (sessionPath: string) =>
		ipcRenderer.invoke("pi:switchSession", sessionPath),
	getAvailableModels: () => ipcRenderer.invoke("pi:getAvailableModels"),
	setModel: (provider: string, modelId: string) =>
		ipcRenderer.invoke("pi:setModel", provider, modelId),
	getAvailableThinkingLevels: () =>
		ipcRenderer.invoke("pi:getAvailableThinkingLevels"),
	setThinkingLevel: (level: string) =>
		ipcRenderer.invoke("pi:setThinkingLevel", level),
	setAutoCompaction: (enabled: boolean) =>
		ipcRenderer.invoke("pi:setAutoCompaction", enabled),
	setAutoRetry: (enabled: boolean) =>
		ipcRenderer.invoke("pi:setAutoRetry", enabled),
	authCheck: (provider: string) => ipcRenderer.invoke("pi:authCheck", provider),
	readFile: (path: string) => ipcRenderer.invoke("pi:readFile", path),
	selectDirectory: () => ipcRenderer.invoke("pi:selectDirectory"),
	getCommands: () => ipcRenderer.invoke("pi:getCommands"),
	reload: () => ipcRenderer.invoke("pi:reload"),
	// --- Right-panel surfaces ---
	ptySpawn: (cwd: string) => ipcRenderer.invoke("pty:spawn", cwd),
	ptyInput: (data: string) => ipcRenderer.send("pty:input", data),
	ptyResize: (cols: number, rows: number) =>
		ipcRenderer.send("pty:resize", cols, rows),
	ptyKill: () => ipcRenderer.send("pty:kill"),
	fsListDir: (p: string) => ipcRenderer.invoke("fs:listDir", p),
	fsReadFile: (p: string) => ipcRenderer.invoke("fs:readFile", p),
	fsWriteFile: (p: string, content: string) =>
		ipcRenderer.invoke("fs:writeFile", p, content),
	gitStatus: () => ipcRenderer.invoke("git:status"),
	gitDiffFile: (p: string) => ipcRenderer.invoke("git:diffFile", p),
	gitInfo: () => ipcRenderer.invoke("git:info"),
	gitRun: (
		action: "commit" | "push" | "pull" | "checkout-branch",
		payload?: { message?: string; name?: string },
	) => ipcRenderer.invoke("git:run", action, payload),
	gitCommitMessage: () => ipcRenderer.invoke("git:commitMessage"),
	gitOpenPr: () => ipcRenderer.invoke("git:openPr"),
	probeCommand: (cmd: "code" | "cursor" | "gh") =>
		ipcRenderer.invoke("shell:probe", cmd),
	openEditor: (editor: "code" | "cursor", cwd: string) =>
		ipcRenderer.invoke("shell:openEditor", editor, cwd),
	openPath: (path: string) => ipcRenderer.invoke("pi:openPath", path),
	browserCapture: (wcId: number) => ipcRenderer.invoke("browser:capture", wcId),
	browserDevtools: (wcId: number) =>
		ipcRenderer.invoke("browser:devtools", wcId),
	// Frameless-window controls (fire-and-forget).
	minimizeWindow: () => ipcRenderer.send("win:minimize"),
	toggleMaximizeWindow: () => ipcRenderer.send("win:toggleMaximize"),
	closeWindow: () => ipcRenderer.send("win:close"),
	onEvent: (
		listener: (e: { tabId: string; event: JsonAgentSessionEvent }) => void,
	) => {
		const handler = (
			_e: unknown,
			payload: { tabId: string; event: JsonAgentSessionEvent },
		) => listener(payload);
		ipcRenderer.on("pi:event", handler);
		return () => ipcRenderer.removeListener("pi:event", handler);
	},
	// PTY streaming events.
	ptyData: (listener: (data: string) => void) => {
		const h = (_e: unknown, data: string) => listener(data);
		ipcRenderer.on("pty:data", h);
		return () => ipcRenderer.removeListener("pty:data", h);
	},
	ptyStarted: (listener: () => void) => {
		const h = () => listener();
		ipcRenderer.on("pty:started", h);
		return () => ipcRenderer.removeListener("pty:started", h);
	},
	ptyExit: (listener: (code: number) => void) => {
		const h = (_e: unknown, code: number) => listener(code);
		ipcRenderer.on("pty:exit", h);
		return () => ipcRenderer.removeListener("pty:exit", h);
	},
};

contextBridge.exposeInMainWorld("pi", api);

export type PiDock = typeof api;
