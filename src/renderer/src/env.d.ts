import type { JsonAgentSessionEvent } from "@earendil-works/pi-coding-agent";
import type { ImageContent } from "@earendil-works/pi-ai";

export type { ImageContent };

/** Minimal local shapes — isolate renderer from pi package types. */
export interface SessionInfo {
	path: string;
	name: string;
	cwd?: string;
	updatedAt: number;
	messageCount?: number;
}

/** A loose session entry (renderer-isolated from pi-core's SessionEntry).
 *  Only the fields the branch tree needs to render are typed. */
export interface SessionEntry {
	type: string;
	id: string;
	parentId: string | null;
	timestamp: string;
	// message entries carry the AgentMessage (loosely typed here)
	message?: {
		role?: string;
		content?: unknown;
	};
	// compaction / branch_summary
	summary?: string;
	// compaction: first entry kept after summarization (older ones omitted)
	firstKeptEntryId?: string;
	// thinking_level_change / model_change
	thinkingLevel?: string;
	provider?: string;
	modelId?: string;
}

/** Renderer-isolated SessionTreeNode (mirrors pi-core's SessionTreeNode). */
export interface SessionTreeNode {
	entry: SessionEntry;
	children: SessionTreeNode[];
	label?: string;
}

/** An extension_ui_request emitted by the engine (renderer-isolated subset of
 *  pi's RpcExtensionUIRequest — interactive + notify + status/widget methods
 *  we surface; setTitle/set_editor_text are ignored). */
export type ExtensionUIRequest =
	| {
			type: "extension_ui_request";
			id: string;
			method: "select";
			title: string;
			options: string[];
			timeout?: number;
	  }
	| {
			type: "extension_ui_request";
			id: string;
			method: "confirm";
			title: string;
			message: string;
			timeout?: number;
	  }
	| {
			type: "extension_ui_request";
			id: string;
			method: "input";
			title: string;
			placeholder?: string;
			timeout?: number;
	  }
	| {
			type: "extension_ui_request";
			id: string;
			method: "editor";
			title: string;
			prefill?: string;
	  }
	| {
			type: "extension_ui_request";
			id: string;
			method: "notify";
			message: string;
			notifyType?: "info" | "warning" | "error";
	  }
	| {
			type: "extension_ui_request";
			id: string;
			method: "setStatus";
			/** Extension-chosen key; same key overwrites, undefined text clears. */
			statusKey: string;
			statusText: string | undefined;
	  }
	| {
			type: "extension_ui_request";
			id: string;
			method: "setWidget";
			/** Extension-chosen key; same key overwrites, undefined lines clear. */
			widgetKey: string;
			widgetLines: string[] | undefined;
			widgetPlacement?: "aboveEditor" | "belowEditor";
	  };

/** The response we write back to the engine's stdin (mirrors pi's
 *  RpcExtensionUIResponse union). */
export type ExtensionUIResponse =
	| { type: "extension_ui_response"; id: string; value: string }
	| { type: "extension_ui_response"; id: string; confirmed: boolean }
	| { type: "extension_ui_response"; id: string; cancelled: true };

export interface AvailableModel {
	provider: string;
	id: string;
	contextWindow: number;
}

/** Token totals across the whole session (input/output/cache, cumulative). */
export interface SessionTokenTotals {
	input: number;
	output: number;
	cacheRead: number;
	cacheWrite: number;
	total: number;
}

export interface SessionStats {
	sessionId?: string;
	sessionFile?: string;
	userMessages?: number;
	assistantMessages?: number;
	toolCalls?: number;
	toolResults?: number;
	totalMessages?: number;
	tokens?: SessionTokenTotals;
	cost?: number;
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

export type UsageRange = "7d" | "30d" | "all";

export interface UsageDayBucket {
	/** YYYY-MM-DD (local). */
	date: string;
	messages: number;
	tokens: number;
	cost: number;
}

export interface UsageProjectBucket {
	cwd: string;
	label: string;
	sessions: number;
	messages: number;
	tokens: number;
	cost: number;
}

export interface UsageModelBucket {
	key: string;
	provider: string;
	model: string;
	messages: number;
	tokens: number;
	cost: number;
}

/** Aggregated usage across all persisted sessions (Claude Code /stats style). */
export interface UsageStats {
	range: UsageRange;
	/** Headline totals — scoped to `range`. */
	totalSessions: number;
	totalMessages: number;
	totalTokens: number;
	totalCost: number;
	/** Fixed 90-day window (oldest→newest, gap-filled), always all-time. */
	days: UsageDayBucket[];
	projects: UsageProjectBucket[];
	models: UsageModelBucket[];
}

/** Matches the api object exposed in src/preload/index.ts. */
export interface PiDockApi {
	start: (tabId: string, cwd: string) => Promise<unknown>;
	setActiveEngine: (tabId: string) => Promise<unknown>;
	stopEngine: (tabId: string) => Promise<unknown>;
	pathExists: (p: string) => Promise<boolean>;
	getHomeDir: () => Promise<string>;
	prompt: (message: string, images?: ImageContent[]) => Promise<unknown>;
	steer: (message: string, images?: ImageContent[]) => Promise<unknown>;
	followUp: (message: string, images?: ImageContent[]) => Promise<unknown>;
	setSteeringMode: (mode: "all" | "one-at-a-time") => Promise<unknown>;
	setFollowUpMode: (mode: "all" | "one-at-a-time") => Promise<unknown>;
	// Session branching. The entry tree mirrors pi's SessionTreeNode but is
	// renderer-isolated (loosely typed entry) so the UI never imports pi-core.
	getTree: () => Promise<{ tree: SessionTreeNode[]; leafId: string | null }>;
	// All stored entries (every branch, storage order) + the current leaf id.
	getEntries: () => Promise<{
		entries: SessionEntry[];
		leafId: string | null;
	}>;
	getForkMessages: () => Promise<Array<{ entryId: string; text: string }>>;
	fork: (entryId: string) => Promise<{ text: string; cancelled: boolean }>;
	clone: () => Promise<{ cancelled: boolean }>;
	// Answer an extension_ui_request (writes extension_ui_response to the engine).
	respondExtensionUi: (response: ExtensionUIResponse) => Promise<unknown>;
	abort: () => Promise<unknown>;
	compact: (instructions?: string) => Promise<unknown>;
	// Rename the session bound to the active client. Void on success.
	setSessionName: (name: string) => Promise<unknown>;
	// Export the active session to HTML. Returns the written { path } or null
	// when the user cancels the native save dialog.
	exportHtml: () => Promise<{ path: string } | null>;
	newSession: () => Promise<unknown>;
	getState: () => Promise<unknown>;
	getMessages: () => Promise<unknown>;
	getSessionStats: () => Promise<SessionStats>;
	getUsageStats: (range: UsageRange) => Promise<UsageStats>;
	listSessions: () => Promise<
		Array<{ path: string; name: string; updatedAt: number }>
	>;
	listAllSessions: () => Promise<SessionInfo[]>;
	deleteSession: (path: string) => Promise<{ ok: boolean; error?: string }>;
	deleteProject: (cwd: string) => Promise<{ ok: boolean; error?: string }>;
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
	onEvent: (
		listener: (e: { tabId: string; event: JsonAgentSessionEvent }) => void,
	) => () => void;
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
