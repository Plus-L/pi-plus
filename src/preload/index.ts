import { contextBridge, ipcRenderer } from "electron";
import type { JsonAgentSessionEvent } from "@earendil-works/pi-coding-agent";

/**
 * Renderer-facing API. KEEP THIS THE SINGLE IPC GROUND TRUTH.
 * The renderer must not import any pi package directly; everything goes
 * through window.piDock.
 */
const api = {
	start: (cwd: string) => ipcRenderer.invoke("pi:start", cwd),
	getHomeDir: () => ipcRenderer.invoke("pi:getHomeDir"),
	prompt: (message: string) => ipcRenderer.invoke("pi:prompt", message),
	steer: (message: string) => ipcRenderer.invoke("pi:steer", message),
	followUp: (message: string) => ipcRenderer.invoke("pi:followUp", message),
	abort: () => ipcRenderer.invoke("pi:abort"),
	newSession: () => ipcRenderer.invoke("pi:newSession"),
	getState: () => ipcRenderer.invoke("pi:getState"),
	getMessages: () => ipcRenderer.invoke("pi:getMessages"),
	getSessionStats: () => ipcRenderer.invoke("pi:getSessionStats"),
	listSessions: () => ipcRenderer.invoke("pi:listSessions"),
	listAllSessions: () => ipcRenderer.invoke("pi:listAllSessions"),
	switchSession: (sessionPath: string) =>
		ipcRenderer.invoke("pi:switchSession", sessionPath),
	getAvailableModels: () => ipcRenderer.invoke("pi:getAvailableModels"),
	setModel: (provider: string, modelId: string) =>
		ipcRenderer.invoke("pi:setModel", provider, modelId),
	getAvailableThinkingLevels: () =>
		ipcRenderer.invoke("pi:getAvailableThinkingLevels"),
	setThinkingLevel: (level: string) =>
		ipcRenderer.invoke("pi:setThinkingLevel", level),
	readFile: (path: string) => ipcRenderer.invoke("pi:readFile", path),
	selectDirectory: () => ipcRenderer.invoke("pi:selectDirectory"),
	getCommands: () => ipcRenderer.invoke("pi:getCommands"),
	reload: () => ipcRenderer.invoke("pi:reload"),
	// Frameless-window controls (fire-and-forget).
	minimizeWindow: () => ipcRenderer.send("win:minimize"),
	toggleMaximizeWindow: () => ipcRenderer.send("win:toggleMaximize"),
	closeWindow: () => ipcRenderer.send("win:close"),
	onEvent: (listener: (event: JsonAgentSessionEvent) => void) => {
		const handler = (_e: unknown, event: JsonAgentSessionEvent) =>
			listener(event);
		ipcRenderer.on("pi:event", handler);
		return () => ipcRenderer.removeListener("pi:event", handler);
	},
};

contextBridge.exposeInMainWorld("pi", api);

export type PiDock = typeof api;
