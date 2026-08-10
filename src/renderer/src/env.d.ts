import type { JsonAgentSessionEvent } from "@earendil-works/pi-coding-agent";

/** Minimal local shapes — isolate renderer from pi package types. */
export interface SessionInfo {
	path: string;
	name: string;
	cwd?: string;
	updatedAt: number;
	messageCount?: number;
}

export interface AvailableModel {
	provider: string;
	id: string;
	contextWindow: number;
}

export interface SessionStats {
	contextUsage?: {
		percent: number | null;
		tokens: number | null;
		contextWindow: number;
	};
}

/** A slash command the engine can resolve (skill / prompt / extension). */
export interface RpcCommandInfo {
	name: string;
	description: string;
	source: "extension" | "prompt" | "skill";
}

/** Matches the api object exposed in src/preload/index.ts. */
export interface PiDockApi {
	start: (cwd: string) => Promise<unknown>;
	getHomeDir: () => Promise<string>;
	prompt: (message: string) => Promise<unknown>;
	steer: (message: string) => Promise<unknown>;
	followUp: (message: string) => Promise<unknown>;
	abort: () => Promise<unknown>;
	newSession: () => Promise<unknown>;
	getState: () => Promise<unknown>;
	getMessages: () => Promise<unknown>;
	getSessionStats: () => Promise<SessionStats>;
	listSessions: () => Promise<
		Array<{ path: string; name: string; updatedAt: number }>
	>;
	listAllSessions: () => Promise<SessionInfo[]>;
	switchSession: (sessionPath: string) => Promise<unknown>;
	getAvailableModels: () => Promise<AvailableModel[]>;
	setModel: (provider: string, modelId: string) => Promise<unknown>;
	getAvailableThinkingLevels: () => Promise<string[]>;
	setThinkingLevel: (level: string) => Promise<unknown>;
	setAutoCompaction: (enabled: boolean) => Promise<unknown>;
	setAutoRetry: (enabled: boolean) => Promise<unknown>;
	authCheck: (
		provider: string,
	) => Promise<{ ok: true; status?: string } | { ok: false; error?: string }>;
	openPath: (path: string) => Promise<string>;
	selectDirectory: () => Promise<string | null>;
	readFile: (
		path: string,
	) => Promise<{ ok: true; content: string } | { ok: false; error: string }>;
	getCommands: () => Promise<RpcCommandInfo[]>;
	reload: () => Promise<unknown>;
	// Frameless-window controls.
	minimizeWindow: () => void;
	toggleMaximizeWindow: () => void;
	closeWindow: () => void;
	onEvent: (listener: (event: JsonAgentSessionEvent) => void) => () => void;
	// Right-panel surfaces: PTY / filesystem / git.
	ptySpawn: (cwd: string) => Promise<{ ok: boolean; error?: string }>;
	ptyInput: (data: string) => void;
	ptyResize: (cols: number, rows: number) => void;
	ptyKill: () => void;
	ptyData: (listener: (data: string) => void) => () => void;
	ptyStarted: (listener: () => void) => () => void;
	ptyExit: (listener: (code: number) => void) => () => void;
	fsListDir: (p: string) => Promise<
		| {
				ok: true;
				root: string;
				entries: Array<{ name: string; path: string; type: "file" | "dir" }>;
		  }
		| { ok: false; error: string }
	>;
	fsReadFile: (
		p: string,
	) => Promise<{ ok: true; content: string } | { ok: false; error: string }>;
	fsWriteFile: (
		p: string,
		content: string,
	) => Promise<{ ok: true } | { ok: false; error: string }>;
	gitDiffFile: (
		p: string,
	) => Promise<{ ok: true; diff: string } | { ok: false; error: string }>;
	gitStatus: () => Promise<
		{ ok: true; status: Record<string, string> } | { ok: false; error: string }
	>;
	gitInfo: () => Promise<
		| {
				ok: true;
				isRepo: true;
				branch: string | null;
				upstream: string | null;
				ahead: number;
				changes: number;
				hasRemote: boolean;
		  }
		| {
				ok: false;
				isRepo: false;
				branch: null;
				upstream: null;
				ahead: 0;
				changes: 0;
				hasRemote: false;
				error: string;
		  }
	>;
	gitRun: (
		action: "commit" | "push" | "pull" | "checkout-branch",
		payload?: { message?: string; name?: string },
	) => Promise<{ ok: true } | { ok: false; error: string }>;
	gitCommitMessage: () => Promise<
		{ ok: true; message: string } | { ok: false; error: string }
	>;
	gitOpenPr: () => Promise<
		{ ok: true; url: string | null } | { ok: false; error: string }
	>;
	probeCommand: (cmd: "code" | "cursor" | "gh") => Promise<{ ok: boolean }>;
	openEditor: (
		editor: "code" | "cursor",
		cwd: string,
	) => Promise<{ ok: boolean; error?: string }>;
	browserCapture: (
		wcId: number,
	) => Promise<{ ok: true; dataUrl: string } | { ok: false; error: string }>;
	browserDevtools: (
		wcId: number,
	) => Promise<{ ok: true } | { ok: false; error: string }>;
}

declare global {
	interface Window {
		pi: PiDockApi;
	}
}
