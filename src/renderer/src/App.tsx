import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { IconArrowDown, IconX } from "@tabler/icons-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { SPRINGS, EASE_OUT } from "./motionTokens";
import {
	SessionSidebarMemo,
	type SessionInfo,
} from "./components/SessionSidebar";
import { SessionTabsMemo, type SessionTabItem } from "./components/SessionTabs";
import { TitleBar } from "./components/TitleBar";
import { MessageRowMemo } from "./components/MessageRow";
import { ToolCardMemo } from "./components/ToolCard";
import { Composer } from "./components/Composer";
import {
	RightPanel,
	type SurfaceKind,
	type RightTab,
} from "./components/RightPanel";
import { StatusBar, type EngineStatus } from "./components/StatusBar";
import { HomePage } from "./components/HomePage";
import { UsageStats } from "./components/UsageStats";
import { EmptyHero } from "./components/EmptyHero";
import { SettingsOverlay, type SectionId } from "./components/SettingsOverlay";
import { ModelPicker, type ModelInfo } from "./components/ModelPicker";
import { ResizablePanel } from "./components/ResizablePanel";
import {
	applyTranscriptEvent,
	appendUserMessage,
	buildTranscriptFromEntries,
	confirmPendingUser,
	createTranscriptState,
	groupBlocks,
	type TranscriptState,
} from "./transcript";
import { contextPath } from "./sessionEntries";
import type {
	SessionStats,
	RpcCommandInfo,
	ImageContent,
	ExtensionUIRequest,
	ExtensionUIResponse,
	SessionEntry,
} from "./env";
import { applyTheme, loadTheme, type ThemeId } from "./themes";
import {
	applyTypography,
	loadFontFamilyCode,
	loadFontFamilyInterface,
	loadFontSizeCode,
	loadFontSizeInterface,
} from "./fonts";
import {
	loadWorkingStyle,
	saveWorkingStyle,
	WorkingIndicator,
	type WorkingStyleId,
} from "./components/WorkingIndicator";
import { InitializingIndicator } from "./components/InitializingIndicator";
import { TurnActivityIndicatorMemo } from "./components/TurnActivityIndicator";
import { ForkPicker } from "./components/ForkPicker";
import { ExtensionDialogs } from "./components/ExtensionDialogs";
import { setLang, type Lang } from "./i18n";

const CWD_KEY = "pi-plus:cwd";
const RECENT_KEY = "pi-plus:recent";
const FALLBACK_CWD = "~";
const MAX_RECENT = 5;

/** Shared empty transcript for the "no active tab" state — a stable reference
 *  so memoized consumers (groups) don't recompute against a fresh object on
 *  every render. Nothing mutates it (all updates go through reducers that
 *  return new states), so sharing one instance is safe. */
const EMPTY_TRANSCRIPT = createTranscriptState();

/** Modifier label for shortcut hints — ⌘ on macOS, Ctrl elsewhere. */
const mod = navigator.userAgent.includes("Mac") ? "⌘" : "Ctrl+";

/** One open conversation in the center tab strip (each tab = one session). */
interface ConversationTab {
	id: string;
	title: string;
	sessionPath: string | null; // null = brand-new / unsaved tab
	cwd: string; // project dir this tab's engine runs in
	transcript: TranscriptState;
	input: string;
	/** True while the session is being created/switched — shows the "pi Initializing…" animation. */
	initializing?: boolean;
	/** Brand-new tab (new session): stays on Home, unbound, until its first prompt. */
	fresh?: boolean;
	/** This tab's engine is mid-turn (per-tab, so a background tab can run while
	 *  you view another). Drives the working indicator + the global `running`. */
	running?: boolean;
}

let tabSeq = 0;
function nextTabId(): string {
	return `tab-${Date.now()}-${tabSeq++}`;
}

function loadCwd(): string {
	try {
		const saved = localStorage.getItem(CWD_KEY);
		if (saved) return saved;
	} catch {
		/* ignore */
	}
	return FALLBACK_CWD;
}

function loadRecent(): string[] {
	try {
		const raw = localStorage.getItem(RECENT_KEY);
		if (raw) return JSON.parse(raw) as string[];
	} catch {
		/* ignore */
	}
	return [];
}

function pushRecent(cwd: string): string[] {
	const next = [cwd, ...loadRecent().filter((d) => d !== cwd)].slice(
		0,
		MAX_RECENT,
	);
	try {
		localStorage.setItem(RECENT_KEY, JSON.stringify(next));
	} catch {
		/* ignore */
	}
	return next;
}

export default function App(): React.JSX.Element {
	const [theme, setTheme] = useState<ThemeId>(loadTheme);
	const [workingStyle, setWorkingStyle] =
		useState<WorkingStyleId>(loadWorkingStyle);
	const [diffWrap, setDiffWrap] = useState(
		() => localStorage.getItem("pi-plus:diff-wrap") === "true",
	);
	const [lang, setLangState] = useState<Lang>(
		() => (localStorage.getItem("pi-plus:lang") as Lang) || "en",
	);
	const [fontFamilyInterface, setFontFamilyInterface] = useState(
		loadFontFamilyInterface,
	);
	const [fontFamilyCode, setFontFamilyCode] = useState(loadFontFamilyCode);
	const [fontSizeInterface, setFontSizeInterface] = useState(
		loadFontSizeInterface,
	);
	const [fontSizeCode, setFontSizeCode] = useState(loadFontSizeCode);
	useEffect(() => {
		setLang(lang);
		localStorage.setItem("pi-plus:lang", lang);
	}, [lang]);
	const [recentDirs, setRecentDirs] = useState<string[]>(loadRecent);
	const [engineStatus, setEngineStatus] = useState<EngineStatus>("idle");
	const [engineError, setEngineError] = useState<string | null>(null);

	const [models, setModels] = useState<ModelInfo[]>([]);
	const [model, setModel] = useState("");
	const [thinkingLevel, setThinkingLevel] = useState("");
	const [thinkingLevels, setThinkingLevels] = useState<string[]>([
		"off",
		"minimal",
		"low",
		"medium",
		"high",
		"xhigh",
		"max",
	]);
	// Engine toggles. autoRetry has no RPC getter, so it starts optimistic
	// (true) and is only corrected by the user toggling it. ponytail: no
	// read-back for auto-retry; if pi ever adds one, load it in refreshModels.
	const [autoCompaction, setAutoCompaction] = useState(true);
	const [autoRetry, setAutoRetry] = useState(true);
	// Steer/follow-up queue modes (read back from session state; default all).
	const [steeringMode, setSteeringMode] = useState<"all" | "one-at-a-time">(
		"all",
	);
	const [followUpMode, setFollowUpMode] = useState<"all" | "one-at-a-time">(
		"all",
	);
	// Per-provider auth status from `pi auth check` (read-only; the full /login
	// flow is interactive-only and not reachable via RPC).
	const [authStatus, setAuthStatus] = useState<
		Record<string, "ready" | "not_ready" | "invalid">
	>({});
	const [sessionStats, setSessionStats] = useState<SessionStats | null>(null);
	const contextUsage = sessionStats?.contextUsage?.percent ?? null;

	const [sessions, setSessions] = useState<SessionInfo[]>([]);
	const [commands, setCommands] = useState<RpcCommandInfo[]>([]);

	// Multi-tab: one open conversation per tab (each = one session).
	const [tabs, setTabs] = useState<ConversationTab[]>([]);
	const [activeTabId, setActiveTabId] = useState<string | null>(null);
	const activeTab =
		tabs.find((t) => t.id === activeTabId) ?? tabs[tabs.length - 1] ?? null;
	const transcript = activeTab?.transcript ?? EMPTY_TRANSCRIPT;
	const input = activeTab?.input ?? "";
	const currentSession = activeTab?.sessionPath ?? null;
	// Per-tab engines: the active tab's project + run state ARE the app's
	// cwd + running. Switching tabs re-derives these for free — no restart.
	const cwd = activeTab?.cwd ?? loadCwd();
	const running = activeTab?.running ?? false;

	const [modelPickerOpen, setModelPickerOpen] = useState(false);
	const [settingsOpen, setSettingsOpen] = useState(false);
	const [settingsSection, setSettingsSection] = useState<string>("general");
	// Fork picker dialog (open from the Branches surface or /fork).
	const [forkPickerOpen, setForkPickerOpen] = useState(false);
	// Extension UI bridge: a queue of pending interactive requests (shown one at
	// a time, head first) + a stack of fire-and-forget notify toasts. These are
	// app-global (not per-tab) so a request from a background tab's extension
	// still surfaces while you view another.
	const [extRequests, setExtRequests] = useState<ExtensionUIRequest[]>([]);
	const [extToasts, setExtToasts] = useState<
		{ id: string; message: string; notifyType?: "info" | "warning" | "error" }[]
	>([]);
	// Extension status lines + widgets (setStatus/setWidget) — keyed maps so a
	// repeated key overwrites and an undefined text/lines clears it. Rendered
	// in the Agents surface. Cleared with the extension's session.
	const [extStatus, setExtStatus] = useState<Record<string, string>>({});
	const [extWidgets, setExtWidgets] = useState<
		Record<string, { lines: string[]; placement?: "aboveEditor" | "belowEditor" }>
	>({});
	// Bumped to force the Branches surface to re-fetch its tree (after a
	// fork/clone lands, or after a turn settles, so the tree stays live).
	const [branchRefreshKey, setBranchRefreshKey] = useState(0);

	const [leftCollapsed, setLeftCollapsed] = useState(false);
	const [rightCollapsed, setRightCollapsed] = useState(true);
	const [rightTabs, setRightTabs] = useState<RightTab[]>([]);
	const [activeRightTab, setActiveRightTab] = useState<string | null>(null);

	const [showJumpPill, setShowJumpPill] = useState(false);
	const reduceMotion = useReducedMotion();

	const scrollRef = useRef<HTMLDivElement>(null);
	const startedRef = useRef(false);
	const activeTabIdRef = useRef<string | null>(null);
	activeTabIdRef.current = activeTabId;
	// Latest values read by the window-level key handler (registered once).
	const runningRef = useRef(running);
	runningRef.current = running;
	const rightCollapsedRef = useRef(rightCollapsed);
	rightCollapsedRef.current = rightCollapsed;
	// Double-Escape guard: two presses within 400ms stop the run (avoids
	// accidental stops from a stray single ESC).
	const lastEscapeRef = useRef(0);

	// ------------------------------------------------------------------
	// Tab helpers
	// ------------------------------------------------------------------

	/** Patch fields on a specific tab (or the active one when id omitted). */
	function patchTab(id: string | null, patch: Partial<ConversationTab>): void {
		setTabs((prev) => {
			const targetId = id ?? activeTabIdRef.current;
			return prev.map((t) => (t.id === targetId ? { ...t, ...patch } : t));
		});
	}

	/** Add a tab (or focus it if it already exists for this session); returns the tab id. */
	function openOrFocusTab(
		make: () => Omit<ConversationTab, "id">,
		dedupeBy?: string,
	): string | null {
		if (dedupeBy) {
			const existing = tabs.find((t) => t.sessionPath === dedupeBy);
			if (existing) {
				setActiveTabId(existing.id);
				return existing.id;
			}
		}
		const tab: ConversationTab = { id: nextTabId(), ...make() };
		setTabs((prev) => [...prev, tab]);
		setActiveTabId(tab.id);
		return tab.id;
	}

	function closeTab(id: string): void {
		// Stop this tab's own engine (each tab owns a pi process).
		void window.pi?.stopEngine(id);
		setTabs((prev) => {
			const next = prev.filter((t) => t.id !== id);
			if (activeTabIdRef.current === id) {
				const fallback = next[next.length - 1] ?? null;
				setActiveTabId(fallback?.id ?? null);
				// Re-activate the now-focused tab's engine (no spawn — just swap).
				if (fallback) void activateTabEngine(fallback.id);
			}
			return next;
		});
	}

	/** Batch-close tabs from the tab-strip context menu. `keepId` survives.
	 *  Mirrors closeTab: stop each doomed tab's engine, then activate the
	 *  survivor (or re-activate keepId if the active tab was among the doomed). */
	function closeTabs(mode: "others" | "right" | "all", keepId: string): void {
		setTabs((prev) => {
			const idx = prev.findIndex((t) => t.id === keepId);
			if (idx === -1) return prev;
			let doomed: ConversationTab[];
			switch (mode) {
				case "others":
					doomed = prev.filter((t) => t.id !== keepId);
					break;
				case "right":
					doomed = prev.slice(idx + 1);
					break;
				case "all":
					doomed = prev;
					break;
			}
			const doomedIds = new Set(doomed.map((t) => t.id));
			for (const t of doomed) void window.pi?.stopEngine(t.id);
			const next = prev.filter((t) => !doomedIds.has(t.id));
			if (mode === "all") {
				// No survivor: clear active, the empty-state path opens a fresh tab.
				setActiveTabId(null);
				return next;
			}
			// If the active tab was doomed, fall back to the keeper.
			if (doomedIds.has(activeTabIdRef.current ?? "")) {
				setActiveTabId(keepId);
				void activateTabEngine(keepId);
			}
			return next;
		});
	}

	// ------------------------------------------------------------------
	// Engine lifecycle
	// ------------------------------------------------------------------

	// Stable refresh callbacks: they only read stable setters + refs, so one
	// useCallback each keeps them referentially stable across renders. That
	// stabilizes their useCallback consumers (handleClone / handleFork), so the
	// memoized RightPanel skips re-render during streaming.
	const refreshSessions = useCallback(async (): Promise<void> => {
		try {
			const list = await window.pi.listAllSessions();
			setSessions(list);
			// Keep tab titles in sync with session names.
			setTabs((prev) =>
				prev.map((t) => {
					if (!t.sessionPath) return t;
					const s = list.find((x) => x.path === t.sessionPath);
					return s && s.name !== t.title ? { ...t, title: s.name } : t;
				}),
			);
			// Point the active tab at the engine's current session.
			const st = (await window.pi.getState()) as {
				sessionFile?: string;
			} | null;
			if (st?.sessionFile) {
				// Skip fresh tabs (brand-new, showing Home): binding a sessionPath
				// would flip them into the thread view before the first prompt.
				const id = activeTabIdRef.current;
				if (id) {
					setTabs((prev) =>
						prev.some((t) => t.id === id && t.fresh)
							? prev
							: prev.map((t) =>
									t.id === id
										? { ...t, sessionPath: st.sessionFile ?? null }
										: t,
								),
					);
				}
			}
		} catch {
			/* ignore */
		}
	}, []);

	const refreshCommands = useCallback(async (): Promise<void> => {
		try {
			const list = await window.pi.getCommands();
			setCommands(list);
		} catch {
			/* ignore */
		}
	}, []);

	/** /reload — re-spawn the engine, then re-fetch its command list. */
	async function handleReload(): Promise<void> {
		try {
			await window.pi.reload();
			await refreshCommands();
		} catch {
			/* ignore */
		}
	}

	const refreshModels = useCallback(async (): Promise<void> => {
		try {
			const list = await window.pi.getAvailableModels();
			setModels(list);
			const [levels, state] = await Promise.all([
				window.pi.getAvailableThinkingLevels().catch(() => [] as string[]),
				window.pi.getState().catch(() => null),
			]);
			if (levels.length > 0) setThinkingLevels(levels);
			const st = state as {
				model?: { provider?: string; id?: string };
				thinkingLevel?: string;
				autoCompactionEnabled?: boolean;
				steeringMode?: "all" | "one-at-a-time";
				followUpMode?: "all" | "one-at-a-time";
			} | null;
			if (st?.model?.provider && st.model.id)
				setModel(`${st.model.provider}/${st.model.id}`);
			if (st?.thinkingLevel) setThinkingLevel(st.thinkingLevel);
			if (typeof st?.autoCompactionEnabled === "boolean")
				setAutoCompaction(st.autoCompactionEnabled);
			if (st?.steeringMode) setSteeringMode(st.steeringMode);
			if (st?.followUpMode) setFollowUpMode(st.followUpMode);
		} catch {
			/* ignore */
		}
	}, []);

	const refreshStats = useCallback(async (): Promise<void> => {
		try {
			const s = (await window.pi.getSessionStats()) as SessionStats | null;
			setSessionStats(s ?? null);
		} catch {
			setSessionStats(null);
		}
	}, []);

	/** Spawn an independent engine for one tab in `cwd`, make it active, and
	 *  refresh its config/stats. Each tab owns its own pi process.
	 *
	 *  `fresh`: start a brand-new session instead of resuming the project's
	 *  most-recent one. pi's RPC process resumes the latest session on boot,
	 *  so WITHOUT this every new tab in the same project would share one
	 *  session file and show identical content — the multi-tab content bug. */
	async function spawnEngineForTab(
		tabId: string,
		cwdArg: string,
		fresh = false,
	): Promise<void> {
		// Bare-browser preview: no window.pi, render UI without an engine.
		if (!window.pi) {
			setEngineStatus("idle");
			return;
		}
		setEngineStatus("connecting");
		setEngineError(null);
		try {
			const resolved = cwdArg === "~" ? await window.pi.getHomeDir() : cwdArg;
			await window.pi.start(tabId, resolved);
			// Each tab must own its own session: pi resumes the project's latest
			// session on boot, so a fresh tab needs an explicit newSession() or it
			// would bind to a sibling tab's session (same content across tabs).
			if (fresh) await window.pi.newSession();
			try {
				localStorage.setItem(CWD_KEY, resolved);
			} catch {
				/* ignore */
			}
			setRecentDirs(pushRecent(resolved));
			setEngineStatus("connected");
			await Promise.all([
				refreshSessions(),
				refreshModels(),
				refreshStats(),
				refreshCommands(),
			]);
		} catch (e) {
			setEngineStatus("error");
			setEngineError(e instanceof Error ? e.message : String(e));
		}
	}

	/** Make an existing tab's engine the active one (tab switch — no spawn, no
	 *  restart) and re-fetch its config/stats so the UI reflects it. */
	async function activateTabEngine(tabId: string): Promise<void> {
		if (!window.pi) return;
		void window.pi.setActiveEngine(tabId).catch(() => {
			/* ignore — a dead engine resurfaces its error on the next op */
		});
		// The target engine is registered (= spawned successfully), so it's
		// connected; clear any error a sibling tab's failed spawn left on the
		// global status. ponytail: engineStatus is global, not per-tab — if a
		// tab's engine dies silently after spawn this can briefly read stale; a
		// dead engine resurfaces its error on the next op.
		setEngineStatus("connected");
		setEngineError(null);
		await Promise.all([refreshModels(), refreshStats(), refreshCommands()]);
	}

	/** Retry the active tab's engine (error banner / status bar). */
	function handleRetry(): void {
		const id = activeTab?.id;
		const dir = activeTab?.cwd ?? loadCwd();
		if (id) void spawnEngineForTab(id, dir);
	}

	// Preload the engine on mount — open the first (fresh) tab in the saved
	// project and spawn its engine. Each tab owns its own pi process, so the
	// initial tab is just the first engine, shown on Home until first prompt.
	useEffect(() => {
		if (startedRef.current) return;
		startedRef.current = true;
		const initialCwd = loadCwd();
		const id = openOrFocusTab(() => ({
			title: "New session",
			sessionPath: null,
			cwd: initialCwd,
			transcript: createTranscriptState(),
			input: "",
			initializing: true,
			fresh: true,
		}));
		if (id)
			void spawnEngineForTab(id, initialCwd, true).then(() =>
				patchTab(id, { initializing: false }),
			);
	}, []);

	// Apply + persist the active theme on the document root.
	useEffect(() => {
		applyTheme(theme);
	}, [theme]);

	// Persist the selected working-indicator style.
	useEffect(() => {
		saveWorkingStyle(workingStyle);
	}, [workingStyle]);

	// Persist diff wrap preference.
	useEffect(() => {
		localStorage.setItem("pi-plus:diff-wrap", String(diffWrap));
	}, [diffWrap]);

	// Apply + persist typography (interface + code families and px sizes).
	useEffect(() => {
		applyTypography(
			fontFamilyInterface,
			fontFamilyCode,
			fontSizeInterface,
			fontSizeCode,
		);
	}, [fontFamilyInterface, fontFamilyCode, fontSizeInterface, fontSizeCode]);

	// App-level keyboard shortcuts (mirror pi TUI app commands). Registered
	// once; reads latest values via refs so handlers stay fresh. Ignored while
	// the user is typing in the composer (a focused textarea still gets combos
	// like Cmd+N, but plain keys never reach here as globals).
	useEffect(() => {
		if (!window.pi) return;
		const onKey = (e: KeyboardEvent): void => {
			const mod = e.metaKey || e.ctrlKey;
			if (mod && !e.shiftKey && !e.altKey) {
				if (e.key.toLowerCase() === "n") {
					e.preventDefault();
					void handleNewSession();
				} else if (e.key.toLowerCase() === "p") {
					e.preventDefault();
					setModelPickerOpen(true);
				} else if (e.key === ",") {
					e.preventDefault();
					setSettingsOpen(true);
				} else if (e.key.toLowerCase() === "b") {
					e.preventDefault();
					setRightCollapsed((v) => !v);
				}
				return;
			}
			if (e.key === "Escape" && runningRef.current) {
				const now = Date.now();
				if (now - lastEscapeRef.current <= 400) {
					handleStop();
				}
				lastEscapeRef.current = now;
			}
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, []);

	// Subscribe to agent events -> route each to its owning tab's transcript +
	// running flag (tagged with the source tab id, so a background tab can
	// generate while you view another). Guarded: window.pi exists only inside
	// Electron; a bare-browser preview should still render the UI.
	useEffect(() => {
		if (!window.pi) return;
		const unsub = window.pi.onEvent(({ tabId, event }) => {
			// Extension UI requests are app-global modals, not transcript
			// events: handle them before tab routing. notify → toast (no
			// response); interactive methods → queue (shown one at a time).
			// (event.type is narrowed to JsonAgentSessionEvent, which excludes
			// extension_ui_request, though the runtime forwards it — read the
			// raw type field.)
			const rawType = (event as { type?: string }).type;
			if (rawType === "extension_ui_request") {
				const req = event as unknown as ExtensionUIRequest;
				if (req.method === "notify") {
					setExtToasts((prev) => [
						...prev,
						{
							id: req.id,
							message: req.message,
							notifyType: req.notifyType,
						},
					]);
				} else if (
					req.method === "confirm" ||
					req.method === "select" ||
					req.method === "input" ||
					req.method === "editor"
				) {
					setExtRequests((prev) => [...prev, req]);
				} else if (req.method === "setStatus") {
					// Keyed upsert; undefined text clears the line.
					setExtStatus((prev) => {
						const next = { ...prev };
						if (req.statusText === undefined) delete next[req.statusKey];
						else next[req.statusKey] = req.statusText;
						return next;
					});
				} else if (req.method === "setWidget") {
					// Keyed upsert; undefined lines clear the widget.
					setExtWidgets((prev) => {
						const next = { ...prev };
						if (req.widgetLines === undefined) delete next[req.widgetKey];
						else
							next[req.widgetKey] = {
								lines: req.widgetLines,
								placement: req.widgetPlacement,
							};
						return next;
					});
				}
				// setTitle/set_editor_text: fire-and-forget UI state changes with
				// no natural surface yet — ignored for now.
				return;
			}
			setTabs((prev) =>
				prev.map((t) => {
					if (t.id !== tabId) return t;
					// The user's prompt was already rendered optimistically on send; the
					// engine echoes it back via message_start. Confirm the pending block
					// instead of pushing a duplicate.
					const isUserStart =
						event.type === "message_start" &&
						(event.message as { role?: string })?.role === "user";
					if (isUserStart) {
						const confirmed = confirmPendingUser(t.transcript);
						if (confirmed) return { ...t, transcript: confirmed };
					}
					// `running` spans agent_start → agent_settled, tracked per tab. agent_end
					// is NOT the end of the turn: auto-retry / compaction / queued
					// follow-ups re-emit agent_start, so resetting there flickers + lets
					// the user send into a busy engine. agent_settled = whole turn done.
					const nextRunning =
						event.type === "agent_start"
							? true
							: event.type === "agent_settled"
								? false
								: t.running;
					return {
						...t,
						transcript: applyTranscriptEvent(t.transcript, event),
						running: nextRunning,
					};
				}),
			);
		});
		return unsub;
	}, []);

	// Auto-scroll: follow only when unlocked; user scroll-up locks it.
	useEffect(() => {
		const el = scrollRef.current;
		if (!el || showJumpPill) return;
		el.scrollTop = el.scrollHeight;
	}, [transcript, showJumpPill]);

	function handleScroll(): void {
		const el = scrollRef.current;
		if (!el) return;
		const nearBottom = el.scrollTop + el.clientHeight >= el.scrollHeight - 100;
		setShowJumpPill(!nearBottom);
	}

	function jumpToLatest(): void {
		const el = scrollRef.current;
		if (!el) return;
		el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
		setShowJumpPill(false);
	}

	// ------------------------------------------------------------------
	// Session actions
	// ------------------------------------------------------------------

	async function startFrom(cwdArg: string): Promise<void> {
		// Selecting a project: if the active tab is still a fresh Home tab, just
		// re-point ITS engine to the new project (start() re-spawns that tab's
		// engine). Otherwise open a new tab. Either way each tab owns its engine.
		if (activeTab?.fresh && activeTab.cwd !== cwdArg) {
			const id = activeTab.id;
			patchTab(id, { cwd: cwdArg, initializing: true, sessionPath: null });
			try {
				await spawnEngineForTab(id, cwdArg, true);
			} finally {
				patchTab(id, { initializing: false });
			}
			return;
		}
		const id = openOrFocusTab(() => ({
			title: "New session",
			sessionPath: null,
			cwd: cwdArg,
			transcript: createTranscriptState(),
			input: "",
			initializing: true,
			fresh: true,
		}));
		try {
			await spawnEngineForTab(id ?? "", cwdArg, true);
		} finally {
			if (id) patchTab(id, { initializing: false });
		}
	}

	async function handleNewSession(): Promise<void> {
		// Open a fresh tab + spawn its own engine in the current project, with
		// the init animation while it boots.
		const dir = activeTab?.cwd ?? loadCwd();
		const id = openOrFocusTab(() => ({
			title: "New session",
			sessionPath: null,
			cwd: dir,
			transcript: createTranscriptState(),
			input: "",
			initializing: true,
			fresh: true,
		}));
		if (!id) return;
		try {
			await spawnEngineForTab(id, dir, true);
			patchTab(id, { initializing: false });
		} catch (e) {
			patchTab(id, { initializing: false });
			setEngineError(e instanceof Error ? e.message : String(e));
		}
	}

	async function handleSwitchSession(sessionPath: string): Promise<void> {
		const session = sessions.find((s) => s.path === sessionPath);
		// Stale-cwd guard: pi's RPC switchSession has no cwdOverride, so a session
		// whose project dir was moved/renamed can NEVER load. Guard up front so we
		// don't spawn a doomed engine — show a clear message instead.
		if (
			session?.cwd &&
			window.pi &&
			!(await window.pi.pathExists(session.cwd))
		) {
			setEngineError(`Project directory no longer exists: ${session.cwd}`);
			return;
		}
		// Already open in a tab? Just activate its engine — no spawn, no restart.
		const existing = tabs.find((t) => t.sessionPath === sessionPath);
		if (existing) {
			setActiveTabId(existing.id);
			await activateTabEngine(existing.id);
			return;
		}
		// New tab: spawn an engine in the session's project, then load the session.
		const dir = session?.cwd ?? cwd;
		const id = openOrFocusTab(
			() => ({
				title: session?.name ?? "Session",
				sessionPath,
				cwd: dir,
				transcript: createTranscriptState(),
				input: "",
				initializing: true,
			}),
			sessionPath,
		);
		if (!id) return;
		try {
			await spawnEngineForTab(id, dir);
			await window.pi.switchSession(sessionPath);
			// Rebuild historical transcript from the session's context path
			// (leaf→root walk + compaction rule), blocks stamped with entryIds.
			let built: TranscriptState;
			try {
				const r = (await window.pi.getEntries()) as {
					entries: SessionEntry[];
					leafId: string | null;
				} | null;
				built = r
					? buildTranscriptFromEntries(contextPath(r.entries, r.leafId))
					: createTranscriptState();
			} catch {
				built = createTranscriptState();
			}
			patchTab(id, { transcript: built, initializing: false });
			await refreshSessions();
			// Re-fetch stats now that the *target* session is loaded — spawnEngineForTab
			// refreshed stats against the boot-resumed session, not this one.
			await refreshStats();
		} catch (e) {
			patchTab(id, { initializing: false });
			setEngineError(e instanceof Error ? e.message : String(e));
		}
	}

	async function handleDeleteSession(sessionPath: string): Promise<void> {
		// Close any tab bound to this session, then remove the file and refresh.
		setTabs((prev) => prev.filter((t) => t.sessionPath !== sessionPath));
		try {
			const r = await window.pi.deleteSession(sessionPath);
			if (!r.ok) throw new Error(r.error ?? "delete failed");
		} catch (e) {
			setEngineError(e instanceof Error ? e.message : String(e));
		}
		await refreshSessions();
	}

	async function handleDeleteProject(cwd: string): Promise<void> {
		const doomed = new Set(
			sessions.filter((s) => s.cwd === cwd).map((s) => s.path),
		);
		setTabs((prev) =>
			prev.filter((t) => !(t.sessionPath && doomed.has(t.sessionPath))),
		);
		try {
			const r = await window.pi.deleteProject(cwd);
			if (!r.ok) throw new Error(r.error ?? "delete failed");
		} catch (e) {
			setEngineError(e instanceof Error ? e.message : String(e));
		}
		await refreshSessions();
	}

	async function handleSend(text: string, images?: ImageContent[]): Promise<void> {
		if (!text || engineStatus !== "connected" || running) return;
		let id: string | null = activeTab?.id ?? null;
		let transcript = activeTab?.transcript ?? null;
		if (!id) {
			// All tabs closed: open a fresh one + spawn its engine, then send.
			transcript = createTranscriptState();
			const dir = loadCwd();
			id = openOrFocusTab(() => ({
				title: "New session",
				sessionPath: null,
				cwd: dir,
				transcript,
				input: "",
				initializing: true,
				fresh: true,
			}));
			if (!id) return;
			try {
				await spawnEngineForTab(id, dir, true);
				if (id) patchTab(id, { initializing: false });
			} catch (e) {
				if (id) patchTab(id, { initializing: false });
				setEngineError(e instanceof Error ? e.message : String(e));
				return;
			}
		}
		if (!id || !transcript) return;
		// Fresh tab (new session still on Home): the first prompt binds it to the
		// engine's current session and flips it into the thread view.
		const isFresh = activeTab?.fresh ?? false;
		// Optimistic: render the user's prompt instantly (before the engine
		// echoes it back over IPC) so the right column updates with no lag. The
		// block is marked pending and confirmed when message_start arrives.
		const next = appendUserMessage(transcript, text);
		patchTab(id, {
			input: "",
			transcript: next,
			...(isFresh ? { fresh: false } : {}),
		});
		if (isFresh) {
			void window.pi
				.getState()
				.then((st) => {
					const s = st as { sessionFile?: string } | null;
					if (s?.sessionFile) patchTab(id, { sessionPath: s.sessionFile });
				})
				.catch(() => {
					/* ignore */
				});
		}
		// Show the working indicator immediately (agent_start arrives later).
		// Running is per-tab: mark THIS tab busy (the active one).
		patchTab(id, { running: true });
		void window.pi.prompt(text, images).catch((e: unknown) => {
			patchTab(id, { running: false });
			setEngineError(e instanceof Error ? e.message : String(e));
		});
	}

	function handleStop(): void {
		void window.pi.abort().catch(() => {
			/* ignore — abort on a dead engine is a no-op */
		});
	}

	/** Steer the agent mid-turn — inject guidance while the current turn is
	 *  still running, without interrupting it (pi steer). Distinct from prompt
	 *  (which would error on a busy engine). The queued count surfaces via the
	 *  turn-activity "queued" chip from queue_update events. */
	function handleSteer(text: string, images?: ImageContent[]): void {
		if (!text || engineStatus !== "connected" || !running) return;
		void window.pi?.steer(text, images).catch((e: unknown) => {
			setEngineError(e instanceof Error ? e.message : String(e));
		});
	}

	/** Manually compact the active session's context (pi compact()). The
	 *  compaction_start/end events drive the in-thread "Compacting context"
	 *  activity chip, so the user sees the work the button kicked off. */
	function handleCompact(): void {
		void window.pi?.compact().catch((e: unknown) => {
			setEngineError(e instanceof Error ? e.message : String(e));
		});
	}

	/** Rename the active session (pi setSessionName). Refreshes sessions so the
	 *  sidebar + tab strip pick up the new name. */
	async function handleRenameSession(name: string): Promise<void> {
		const trimmed = name.trim();
		if (!trimmed) return;
		const id = activeTab?.id;
		try {
			await window.pi?.setSessionName(trimmed);
			// Optimistically update the active tab title; refreshSessions syncs
			// the sidebar and corrects any drift.
			if (id) patchTab(id, { title: trimmed });
			await refreshSessions();
		} catch (e) {
			setEngineError(e instanceof Error ? e.message : String(e));
		}
	}

	/** Export the active session to a self-contained HTML file. Main opens a
	 *  native save dialog; null return = user cancelled (silent, not an error). */
	async function handleExportSession(): Promise<void> {
		try {
			const r = await window.pi?.exportHtml();
			// null = cancelled; a path = success. Surface nothing on cancel.
			if (r === undefined) return;
			if (r === null) return;
		} catch (e) {
			setEngineError(e instanceof Error ? e.message : String(e));
		}
	}

	function handleInputChange(value: string): void {
		if (!activeTab) return;
		patchTab(activeTab.id, { input: value });
	}

	// Agent status for the Agents surface. Memoized so RightPanel (memoized)
	// doesn't re-render on every transcript token during streaming - only when
	// one of these discrete values actually changes. extStatus/extWidgets are
	// discrete keyed maps that only change on setStatus/setWidget requests.
	const agentStatus = useMemo(
		() => ({
			engineStatus,
			running,
			model,
			thinkingLevel,
			contextPercent: contextUsage,
			extStatus,
			extWidgets,
		}),
		[
			engineStatus,
			running,
			model,
			thinkingLevel,
			contextUsage,
			extStatus,
			extWidgets,
		],
	);

	function handleSetModel(compositeId: string): void {
		const slash = compositeId.indexOf("/");
		if (slash <= 0 || slash === compositeId.length - 1) return;
		const provider = compositeId.slice(0, slash);
		const id = compositeId.slice(slash + 1);
		setModel(compositeId);
		void window.pi.setModel(provider, id).catch((e: unknown) => {
			setEngineError(e instanceof Error ? e.message : String(e));
		});
	}

	function handleThinkingChange(level: string): void {
		setThinkingLevel(level);
		void window.pi.setThinkingLevel(level).catch(() => {
			/* ignore */
		});
	}

	function handleToggleCompaction(enabled: boolean): void {
		setAutoCompaction(enabled);
		void window.pi.setAutoCompaction(enabled).catch(() => {
			/* ignore */
		});
	}

	function handleToggleRetry(enabled: boolean): void {
		setAutoRetry(enabled);
		void window.pi.setAutoRetry(enabled).catch(() => {
			/* ignore */
		});
	}

	function handleSetSteeringMode(mode: "all" | "one-at-a-time"): void {
		setSteeringMode(mode);
		void window.pi?.setSteeringMode(mode).catch(() => {
			/* ignore */
		});
	}

	function handleSetFollowUpMode(mode: "all" | "one-at-a-time"): void {
		setFollowUpMode(mode);
		void window.pi?.setFollowUpMode(mode).catch(() => {
			/* ignore */
		});
	}

	// Fetch per-provider auth status (read-only, via pi auth check). The full
	// /login flow is interactive-only; this only reflects whether each real
	// provider currently has credentials configured. Batched + TTL-cached in
	// main, so a settings-page open just re-reads the cache.
	const refreshAuth = useCallback(async () => {
		const providers = Array.from(new Set(models.map((m) => m.provider)));
		if (!window.pi || providers.length === 0) return;
		const next: Record<string, "ready" | "not_ready" | "invalid"> = {};
		await Promise.all(
			providers.map(async (p) => {
				try {
					const r = await window.pi.authCheck(p);
					if (
						r.ok &&
						(r.status === "ready" ||
							r.status === "not_ready" ||
							r.status === "invalid")
					)
						next[p] = r.status;
				} catch {
					/* ignore */
				}
			}),
		);
		setAuthStatus(next);
	}, [models]);

	// Refresh per-provider auth status whenever the settings overlay opens.
	useEffect(() => {
		if (settingsOpen) void refreshAuth();
	}, [settingsOpen, refreshAuth]);

	// ------------------------------------------------------------------
	// Right panel: surfaces fetch their own data (pty/fs/git via window.pi);
	// only tab bookkeeping lives here.
	// ------------------------------------------------------------------

	// Stable so the memoized MessageRow/ToolCard comparators can skip re-render
	// during streaming (an inline openDiff would defeat the memo every token).
	const openDiff = useCallback((path: string) => {
		const id = `diff:${path}`;
		setRightTabs((prev) =>
			prev.some((t) => t.id === id)
				? prev
				: [...prev, { id, kind: "diff", path }],
		);
		setActiveRightTab(id);
		setRightCollapsed(false);
	}, []);

	const closeRightTab = useCallback(
		(id: string) => {
			setRightTabs((prev) => {
				const next = prev.filter((t) => t.id !== id);
				if (activeRightTab === id) setActiveRightTab(next[0]?.id ?? null);
				return next;
			});
		},
		[activeRightTab],
	);

	const addRightSurface = useCallback((kind: SurfaceKind) => {
		const id = `${kind}:${Date.now()}`;
		setRightTabs((prev) => [...prev, { id, kind }]);
		setActiveRightTab(id);
		setRightCollapsed(false);
	}, []);

	// Open (or focus) the Branches surface. Stable so the BranchesSurface props
	// stay referentially stable and skip re-render during streaming.
	// Stable open-fork-picker for the Branches surface.
	const openForkPicker = useCallback(() => setForkPickerOpen(true), []);

	// Extension UI bridge: send the renderer's answer back to the engine, then
	// drop the answered request from the queue (the next one, if any, shows).
	const respondExt = useCallback((response: ExtensionUIResponse) => {
		void window.pi?.respondExtensionUi(response);
		setExtRequests((prev) => prev.filter((r) => r.id !== response.id));
	}, []);
	const dismissExtToast = useCallback((id: string) => {
		setExtToasts((prev) => prev.filter((t) => t.id !== id));
	}, []);

	/** Clone the current branch (pi clone). After it lands the engine is on a
	 *  duplicate branch; refresh the tree + sessions so the UI reflects it. */
	const handleClone = useCallback(async () => {
		try {
			const r = await window.pi?.clone();
			if (r?.cancelled) return;
			await refreshSessions();
			setBranchRefreshKey((k) => k + 1);
		} catch (e) {
			setEngineError(e instanceof Error ? e.message : String(e));
		}
	}, [refreshSessions]);

	/** Fork from a chosen message (pi fork). pivots the session onto a new
	 *  branch and returns a continuation prompt. Returns the raw pi result so
	 *  the ForkPicker can pre-fill the composer / handle cancellation. */
	const handleFork = useCallback(
		async (
			entryId: string,
		): Promise<{ text: string; cancelled: boolean } | null> => {
			try {
				const r = await window.pi?.fork(entryId);
				if (!r) return null;
				if (!r.cancelled) {
					// The session pivoted onto a new branch; rebuild the transcript
					// from the new leaf's context path. Passing the previous state
					// makes this INCREMENTAL: blocks before the fork point keep
					// their object references (memoized rows skip re-render), so
					// only the diverged tail is rebuilt — the large-session win.
					const id = activeTab?.id;
					if (id) {
						try {
							const e = (await window.pi?.getEntries()) as {
								entries: SessionEntry[];
								leafId: string | null;
							} | null;
							if (e) {
								const tab = tabs.find((t) => t.id === id);
								patchTab(id, {
									transcript: buildTranscriptFromEntries(
										contextPath(e.entries, e.leafId),
										tab?.transcript,
									),
								});
							}
						} catch {
							/* ignore — tree refresh still reflects the pivot */
						}
					}
					await refreshSessions();
					setBranchRefreshKey((k) => k + 1);
				}
				return r;
			} catch (e) {
				setEngineError(e instanceof Error ? e.message : String(e));
				return null;
			}
		},
			[activeTab?.id, refreshSessions],
	);

	// Precise message-level fork: the hover affordance passes the message's
	// entryId straight to handleFork (fork + incremental prefix-preserving
	// rebuild + refreshes). Stable callback — memoized rows must not re-render
	// on streaming; MessageRow's canForkBlock gate decides per block whether
	// the affordance renders at all.
	const forkFromMessage = useCallback(
		(entryId: string) => {
			void handleFork(entryId);
		},
		[handleFork],
	);

	// ------------------------------------------------------------------
	// Render
	// ------------------------------------------------------------------

	const groups = useMemo(
		() => groupBlocks(transcript.blocks),
		[transcript.blocks],
	);
	const engineReady = engineStatus === "connected";
	const activeTabInitializing = activeTab?.initializing ?? false;
	const hasSession =
		engineReady &&
		tabs.length > 0 &&
		(currentSession !== null || transcript.blocks.length > 0);
	const tabItems: SessionTabItem[] = tabs.map((t) => ({
		id: t.id,
		title: t.title,
		hasSession: t.sessionPath !== null,
	}));

	return (
		<div className="flex h-full flex-col bg-ink-950 text-ink-200">
			{/* Frameless window title bar (holds sidebar toggles / git / open / panel toggle) */}
			<TitleBar
				cwd={cwd}
				leftCollapsed={leftCollapsed}
				rightCollapsed={rightCollapsed}
				onToggleLeft={() => setLeftCollapsed((v) => !v)}
				onToggleRight={() => setRightCollapsed((v) => !v)}
			/>

			<div className="flex min-h-0 flex-1">
				{/* Left sidebar (collapsible + drag-resizable) */}
				<ResizablePanel
					side="left"
					collapsed={leftCollapsed}
					onToggle={() => setLeftCollapsed((v) => !v)}
					defaultWidth={256}
					minWidth={200}
					maxWidth={380}
					railLabel="Sessions"
				>
					<SessionSidebarMemo
						activeId={currentSession ?? ""}
						onSelect={(p) => void handleSwitchSession(p)}
						onNewSession={() => void handleNewSession()}
						onNewProjectSession={startFrom}
						onOpenSettings={() => setSettingsOpen(true)}
						onDeleteSession={(p) => void handleDeleteSession(p)}
						onDeleteProject={(cwd) => void handleDeleteProject(cwd)}
						sessions={sessions}
					/>
				</ResizablePanel>

				{/* Center: session tabs + header + message stream */}
				<main className="relative flex min-w-0 flex-1 flex-col">
					{/* Center multi-session tab strip */}
					<SessionTabsMemo
						tabs={tabItems}
						activeId={activeTabId}
						onActivate={(id) => {
							const target = tabs.find((t) => t.id === id);
							if (!target) return;
							setActiveTabId(id);
							// Always swap to this tab's engine on click (fresh tabs have a
							// spawned engine too; without this, typing into a fresh tab
							// after switching from a sibling would send to the wrong engine).
							void activateTabEngine(id);
						}}
						onClose={closeTab}
						onCloseBatch={closeTabs}
						onRename={(id, name) => {
							// setSessionName renames the active client session, so swap to
							// the target tab's engine first (it owns that session).
							void activateTabEngine(id).then(() =>
								handleRenameSession(name),
							);
						}}
						onNew={() => void handleNewSession()}
					/>

					{/* Non-blocking engine error banner */}
					<AnimatePresence initial={false}>
						{engineError && (
							<motion.div
								initial={reduceMotion ? false : { opacity: 0, y: -8 }}
								animate={{ opacity: 1, y: 0 }}
								exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
								transition={{ duration: 0.2, ease: EASE_OUT }}
								className="flex items-center gap-2 border-b border-err-500/40 bg-err-500/10 px-4 py-1.5 text-[12px] text-err-400"
							>
								<span className="min-w-0 flex-1 truncate">
									Engine failed: {engineError}
								</span>
								<button
									onClick={handleRetry}
									className="shrink-0 rounded border border-err-500/50 px-2 py-0.5 text-[11px] transition-colors hover:bg-err-500/20"
								>
									Retry
								</button>
								<button
									onClick={() => setEngineError(null)}
									className="shrink-0 text-err-400/70 transition-colors hover:text-err-300"
								>
									<IconX size={13} />
								</button>
							</motion.div>
						)}
					</AnimatePresence>

					{/* Content: active session or home */}
					{hasSession || activeTabInitializing ? (
						<div className="relative flex min-h-0 flex-1 flex-col">
							{/* Keyed per tab: switching conversations gets a quiet
						    fade+rise so the swap reads as a state transition, not a
						    hard cut. Mount-only (no exit) to avoid double-layout. */}
							<motion.div
								key={activeTab.id}
								className="flex-1 overflow-y-auto pb-40"
								ref={scrollRef}
								onScroll={handleScroll}
								initial={reduceMotion ? false : { opacity: 0, y: 8 }}
								animate={{ opacity: 1, y: 0 }}
								transition={{ duration: 0.22, ease: EASE_OUT }}
							>
								<div className="mx-auto max-w-[760px] px-4 py-6">
									{groups.map((g, i) =>
										g.kind === "message" ? (
											<MessageRowMemo
												key={`m-${i}`}
												group={g}
												onOpenDiff={openDiff}
												onFork={
													engineReady && !running ? forkFromMessage : undefined
												}
											/>
										) : (
											<ToolCardMemo
												key={`t-${i}`}
												tool={g.tool}
												onOpenDiff={openDiff}
											/>
										),
									)}
									{/* working — follows the agent's content: always at the bottom of
									    the thread while the turn runs (Claude Code style). The activity
									    chips above it surface what the agent is doing this instant
									    (compacting / retrying / queued) so a mid-turn compaction or
									    auto-retry never reads as "stuck". */}
									{running && (
										<div className="mt-1 mb-4 ml-8 flex flex-col items-start gap-2">
											<TurnActivityIndicatorMemo activity={transcript.activity} />
											<WorkingIndicator style={workingStyle} />
										</div>
									)}
									{/* initializing — session boot (new session / switching): show progress */}
									{groups.length === 0 && activeTabInitializing && (
										<div className="flex justify-center pt-20">
											<InitializingIndicator />
										</div>
									)}
									{groups.length === 0 &&
										engineReady &&
										!activeTabInitializing && (
											<motion.div
												className="pt-[14vh]"
												initial={reduceMotion ? false : { opacity: 0, y: 8 }}
												animate={{ opacity: 1, y: 0 }}
												transition={{ duration: 0.22, ease: EASE_OUT }}
											>
												<EmptyHero compact>
													{/* Compact usage dashboard — heatmap + headline tiles */}
													<div className="mt-6 w-full max-w-[560px]">
														<UsageStats
															compact
															onOpenFull={() => {
																setSettingsSection("usage");
																setSettingsOpen(true);
															}}
														/>
													</div>
												</EmptyHero>
											</motion.div>
										)}
								</div>
							</motion.div>

							{/* scroll-to-end pill — z-30 above composer (z-20), bottom-44 clears its height.
						    No backdrop-blur: it floats over a streaming/scrolling transcript, so a blur
						    would re-composite on every token. Solid surface instead. */}
							<AnimatePresence>
								{showJumpPill && (
									<motion.div
										initial={
											reduceMotion ? false : { opacity: 0, y: 8, scale: 0.96 }
										}
										animate={{ opacity: 1, y: 0, scale: 1 }}
										exit={
											reduceMotion
												? { opacity: 0 }
												: { opacity: 0, y: 6, scale: 0.97 }
										}
										transition={
											reduceMotion
												? { duration: 0 }
												: SPRINGS.pop
										}
										className="pointer-events-none absolute inset-x-0 bottom-44 z-30 flex justify-center"
									>
										<button
											className="pointer-events-auto flex items-center gap-1.5 rounded-full border border-ink-600 bg-ink-900 px-3 py-1.5 text-[11px] text-ink-400 shadow-lg transition-colors hover:border-ink-500 hover:text-ink-200"
											onClick={jumpToLatest}
										>
											<IconArrowDown size={12} /> Jump to latest
										</button>
									</motion.div>
								)}
							</AnimatePresence>

							{/* Overlay composer — keyed per tab so each tab owns its draft locally */}
							<div className="pointer-events-none absolute inset-x-0 bottom-0 z-20">
								<Composer
									key={activeTab.id}
									value={input}
									onChange={handleInputChange}
									commands={commands}
									model={model}
									cwd={cwd}
									recentProjects={recentDirs}
									onSelectProject={(dir) => void startFrom(dir)}
									onOpenModelPicker={() => setModelPickerOpen(true)}
									onOpenSettings={() => setSettingsOpen(true)}
									onNewSession={() => void handleNewSession()}
									onQuit={() => window.pi?.closeWindow()}
									onReload={() => void handleReload()}
									onSend={handleSend}
									onSteer={handleSteer}
									running={running}
									onStop={handleStop}
									disabled={!engineReady}
								/>
							</div>
						</div>
					) : (
						<HomePage
							engineReady={engineReady}
							onOpenUsage={() => {
								setSettingsSection("usage");
								setSettingsOpen(true);
							}}
						>
							{/* Bottom-docked composer — same component as the session view */}
							<Composer
								key="home"
								value={input}
								onChange={handleInputChange}
								commands={commands}
								model={model}
								cwd={cwd}
								recentProjects={recentDirs}
								onSelectProject={(dir) => void startFrom(dir)}
								onOpenModelPicker={() => setModelPickerOpen(true)}
								onOpenSettings={() => setSettingsOpen(true)}
								onNewSession={() => void handleNewSession()}
								onQuit={() => window.pi?.closeWindow()}
								onReload={() => void handleReload()}
								onSend={handleSend}
								onSteer={handleSteer}
								running={running}
								onStop={handleStop}
								disabled={!engineReady}
							/>
						</HomePage>
					)}
				</main>

				{/* Right panel (collapsible + drag-resizable) */}
				<ResizablePanel
					side="right"
					collapsed={rightCollapsed}
					onToggle={() => setRightCollapsed((v) => !v)}
					defaultWidth={360}
					minWidth={280}
					maxWidth={1040}
					railLabel="Panel"
				>
					<RightPanel
						tabs={rightTabs}
						activeTab={activeRightTab}
						onActivate={setActiveRightTab}
						onClose={closeRightTab}
						onAddSurface={addRightSurface}
						status={agentStatus}
						diffWrap={diffWrap}
						onClone={handleClone}
						onFork={openForkPicker}
						branchRefreshKey={branchRefreshKey}
						lang={lang}
					/>
				</ResizablePanel>
			</div>

			{/* Bottom status bar */}
			<StatusBar
				engineStatus={engineStatus}
				contextUsage={contextUsage}
				sessionStats={sessionStats}
				onRetry={handleRetry}
				onCompact={handleCompact}
				canCompact={engineReady && !running}
				onExport={engineReady ? handleExportSession : undefined}
				shortcuts={[
					{ keys: `${mod}N`, label: "New session" },
					{ keys: `${mod}P`, label: "Open model picker" },
					{ keys: `${mod},`, label: "Open settings" },
					{ keys: `${mod}B`, label: "Toggle right panel" },
					{ keys: "Esc Esc", label: "Stop / interrupt" },
					{ keys: `${mod}Enter`, label: "Send prompt" },
				]}
			/>

			{/* Model picker dialog */}
			<ModelPicker
				open={modelPickerOpen}
				onClose={() => setModelPickerOpen(false)}
				currentModel={model}
				onSelect={handleSetModel}
				models={models}
				thinkingLevel={thinkingLevel}
				onThinkingChange={handleThinkingChange}
				thinkingLevels={thinkingLevels}
			/>

			{/* Fork picker dialog — branch from any past message */}
			<ForkPicker
				open={forkPickerOpen}
				onClose={() => setForkPickerOpen(false)}
				onFork={handleFork}
				onPrefill={(text) => {
					// Seed the active tab's input so the Composer picks it up.
					if (activeTab) patchTab(activeTab.id, { input: text });
				}}
			/>

			{/* Extension UI bridge — interactive request modals + notify toasts */}
			<ExtensionDialogs
				request={extRequests[0] ?? null}
				toasts={extToasts}
				respond={respondExt}
				dismissToast={dismissExtToast}
			/>

			{/* Settings overlay */}
			<AnimatePresence>
				{settingsOpen && (
					<SettingsOverlay
						onClose={() => setSettingsOpen(false)}
						cwd={cwd}
						theme={theme}
						onThemeChange={setTheme}
						workingStyle={workingStyle}
						onWorkingStyleChange={setWorkingStyle}
						models={models}
						currentModel={model}
						onSelectModel={handleSetModel}
						autoCompaction={autoCompaction}
						onToggleCompaction={handleToggleCompaction}
						autoRetry={autoRetry}
						onToggleRetry={handleToggleRetry}
						steeringOneAtATime={steeringMode === "one-at-a-time"}
						onSteeringModeChange={(one) => handleSetSteeringMode(one ? "one-at-a-time" : "all")}
						followUpOneAtATime={followUpMode === "one-at-a-time"}
						onFollowUpModeChange={(one) => handleSetFollowUpMode(one ? "one-at-a-time" : "all")}
						authStatus={authStatus}
						onRefreshAuth={refreshAuth}
						diffWrap={diffWrap}
						onDiffWrapChange={setDiffWrap}
						lang={lang}
						onLangChange={setLangState}
						fontFamilyInterface={fontFamilyInterface}
						onFontFamilyInterfaceChange={setFontFamilyInterface}
						fontFamilyCode={fontFamilyCode}
						onFontFamilyCodeChange={setFontFamilyCode}
						fontSizeInterface={fontSizeInterface}
						onFontSizeInterfaceChange={setFontSizeInterface}
						fontSizeCode={fontSizeCode}
						onFontSizeCodeChange={setFontSizeCode}
						initialSection={settingsSection as SectionId}
					/>
				)}
			</AnimatePresence>
		</div>
	);
}
