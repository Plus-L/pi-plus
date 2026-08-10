import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { IconArrowDown, IconX } from "@tabler/icons-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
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
import { SettingsOverlay } from "./components/SettingsOverlay";
import { ModelPicker, type ModelInfo } from "./components/ModelPicker";
import { ResizablePanel } from "./components/ResizablePanel";
import {
	applyTranscriptEvent,
	appendUserMessage,
	buildTranscriptFromMessages,
	confirmPendingUser,
	createTranscriptState,
	groupBlocks,
	type TranscriptState,
} from "./transcript";
import type { SessionStats, RpcCommandInfo } from "./env";
import { applyTheme, loadTheme, type ThemeId } from "./themes";
import {
	loadWorkingStyle,
	saveWorkingStyle,
	WorkingIndicator,
	type WorkingStyleId,
} from "./components/WorkingIndicator";
import { InitializingIndicator } from "./components/InitializingIndicator";
import { setLang, type Lang } from "./i18n";

const CWD_KEY = "pi-plus:cwd";
const RECENT_KEY = "pi-plus:recent";
const FALLBACK_CWD = "~";
const MAX_RECENT = 5;

/** Modifier label for shortcut hints — ⌘ on macOS, Ctrl elsewhere. */
const mod = navigator.userAgent.includes("Mac") ? "⌘" : "Ctrl+";

/** One open conversation in the center tab strip (each tab = one session). */
interface ConversationTab {
	id: string;
	title: string;
	sessionPath: string | null; // null = brand-new / unsaved tab
	transcript: TranscriptState;
	input: string;
	/** True while the session is being created/switched — shows the "pi Initializing…" animation. */
	initializing?: boolean;
	/** Brand-new tab (new session): stays on Home, unbound, until its first prompt. */
	fresh?: boolean;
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
	useEffect(() => {
		setLang(lang);
		localStorage.setItem("pi-plus:lang", lang);
	}, [lang]);
	const [cwd, setCwd] = useState(loadCwd);
	const [recentDirs, setRecentDirs] = useState<string[]>(loadRecent);
	const [engineStatus, setEngineStatus] = useState<EngineStatus>("idle");
	const [engineError, setEngineError] = useState<string | null>(null);

	const [running, setRunning] = useState(false);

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
	// Per-provider auth status from `pi auth check` (read-only; the full /login
	// flow is interactive-only and not reachable via RPC).
	const [authStatus, setAuthStatus] = useState<
		Record<string, "ready" | "not_ready" | "invalid">
	>({});
	const [contextUsage, setContextUsage] = useState<number | null>(null);

	const [sessions, setSessions] = useState<SessionInfo[]>([]);
	const [commands, setCommands] = useState<RpcCommandInfo[]>([]);

	// Multi-tab: one open conversation per tab (each = one session).
	const [tabs, setTabs] = useState<ConversationTab[]>([]);
	const [activeTabId, setActiveTabId] = useState<string | null>(null);
	const activeTab =
		tabs.find((t) => t.id === activeTabId) ?? tabs[tabs.length - 1] ?? null;
	const transcript = activeTab?.transcript ?? createTranscriptState();
	const input = activeTab?.input ?? "";
	const currentSession = activeTab?.sessionPath ?? null;

	const [modelPickerOpen, setModelPickerOpen] = useState(false);
	const [settingsOpen, setSettingsOpen] = useState(false);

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
		setTabs((prev) => {
			const next = prev.filter((t) => t.id !== id);
			if (activeTabIdRef.current === id) {
				const fallback = next[next.length - 1] ?? null;
				setActiveTabId(fallback?.id ?? null);
			}
			return next;
		});
	}

	// ------------------------------------------------------------------
	// Engine lifecycle
	// ------------------------------------------------------------------

	async function refreshSessions(): Promise<void> {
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
	}

	async function refreshCommands(): Promise<void> {
		try {
			const list = await window.pi.getCommands();
			setCommands(list);
		} catch {
			/* ignore */
		}
	}

	/** /reload — re-spawn the engine, then re-fetch its command list. */
	async function handleReload(): Promise<void> {
		try {
			await window.pi.reload();
			await refreshCommands();
		} catch {
			/* ignore */
		}
	}

	async function refreshModels(): Promise<void> {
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
			} | null;
			if (st?.model?.provider && st.model.id)
				setModel(`${st.model.provider}/${st.model.id}`);
			if (st?.thinkingLevel) setThinkingLevel(st.thinkingLevel);
			if (typeof st?.autoCompactionEnabled === "boolean")
				setAutoCompaction(st.autoCompactionEnabled);
		} catch {
			/* ignore */
		}
	}

	async function refreshStats(): Promise<void> {
		try {
			const s = (await window.pi.getSessionStats()) as SessionStats | null;
			setContextUsage(s?.contextUsage?.percent ?? null);
		} catch {
			setContextUsage(null);
		}
	}

	async function startEngine(cwdArg: string): Promise<void> {
		// Bare-browser preview: no window.pi, render UI without an engine.
		if (!window.pi) {
			setEngineStatus("idle");
			return;
		}
		setEngineStatus("connecting");
		setEngineError(null);
		try {
			const resolved = cwdArg === "~" ? await window.pi.getHomeDir() : cwdArg;
			await window.pi.start(resolved);
			setCwd(resolved);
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

	// Preload the engine on mount — no Start button (DESIGN.md §5).
	useEffect(() => {
		if (startedRef.current) return;
		startedRef.current = true;
		void startEngine(loadCwd());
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

	// Subscribe to agent events -> drive the active tab's transcript + running.
	// Guarded: window.pi exists only inside Electron (injected by preload);
	// a bare-browser preview of the renderer should still render the UI.
	useEffect(() => {
		if (!window.pi) return;
		const unsub = window.pi.onEvent((event) => {
			setTabs((prev) => {
				const id = activeTabIdRef.current;
				return prev.map((t) => {
					if (t.id !== id) return t;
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
					return {
						...t,
						transcript: applyTranscriptEvent(t.transcript, event),
					};
				});
			});
			if (event.type === "agent_start") setRunning(true);
			// `running` spans agent_start → agent_settled. agent_end is NOT the end
			// of the turn: auto-retry / compaction / queued follow-ups re-emit
			// agent_start after it, so resetting running there flickers the
			// indicator and lets the user send into a busy engine (which rejects
			// with "Agent is already processing"). agent_settled fires only when
			// the whole turn (incl. retries) is done.
			else if (event.type === "agent_settled") setRunning(false);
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
		// Open the tab immediately with the init animation, then either bind the
		// already-running engine (same cwd) or boot it in the new directory.
		const id = openOrFocusTab(() => ({
			title: "New session",
			sessionPath: null,
			transcript: createTranscriptState(),
			input: "",
			initializing: true,
		}));
		try {
			if (engineReady && cwdArg === cwd) {
				// Engine already runs in this directory — just bind its current session.
				const st = (await window.pi.getState()) as {
					sessionFile?: string;
				} | null;
				if (st?.sessionFile) patchTab(id, { sessionPath: st.sessionFile });
				await refreshSessions();
			} else {
				await startEngine(cwdArg);
			}
		} finally {
			if (id) patchTab(id, { initializing: false });
		}
	}

	async function handleNewSession(): Promise<void> {
		// Open the tab immediately with the init animation, then create the
		// session in the background — no dead wait with zero feedback.
		const id = openOrFocusTab(() => ({
			title: "New session",
			sessionPath: null,
			transcript: createTranscriptState(),
			input: "",
			initializing: true,
			fresh: true,
		}));
		try {
			await window.pi.newSession();
			await refreshSessions();
			if (id) patchTab(id, { initializing: false });
		} catch (e) {
			if (id) patchTab(id, { initializing: false });
			setEngineError(e instanceof Error ? e.message : String(e));
		}
	}

	async function handleSwitchSession(sessionPath: string): Promise<void> {
		// Open/focus the tab immediately with the init animation, then load the
		// history in the background — no dead wait with zero feedback.
		const session = sessions.find((s) => s.path === sessionPath);
		const id = openOrFocusTab(
			() => ({
				title: session?.name ?? "Session",
				sessionPath,
				transcript: createTranscriptState(),
				input: "",
				initializing: true,
			}),
			sessionPath,
		);
		if (id) patchTab(id, { initializing: true });
		try {
			// Cross-project: if this session lives in a different working directory
			// than the engine, re-spawn in that cwd first. switchSession only swaps
			// the conversation file, not the working dir — the Composer's PROJECT
			// and the right-panel Files/Diff/Terminal roots would stay on the old
			// project otherwise. startEngine handles re-rooting FS/Git/Terminal
			// and sets `cwd` state so the whole GUI follows the session.
			if (session?.cwd && session.cwd !== cwd) {
				await startEngine(session.cwd);
			}
			await window.pi.switchSession(sessionPath);
			// Rebuild historical transcript from stored messages.
			let built: TranscriptState;
			try {
				const msgs = (await window.pi.getMessages()) as unknown[];
				built = buildTranscriptFromMessages(msgs);
			} catch {
				built = createTranscriptState();
			}
			if (id) patchTab(id, { transcript: built, initializing: false });
			await Promise.all([refreshSessions(), refreshStats()]);
		} catch (e) {
			if (id) patchTab(id, { initializing: false });
			setEngineError(e instanceof Error ? e.message : String(e));
		}
	}

	async function handleSend(text: string): Promise<void> {
		if (!text || engineStatus !== "connected" || running) return;
		let id: string | null = activeTab?.id ?? null;
		let transcript = activeTab?.transcript ?? null;
		if (!id) {
			// Home (no tab yet): open one bound to the engine's current session,
			// then send into it. The fresh transcript must live in this closure —
			// re-reading activeTab after the setState wouldn't see the new tab yet,
			// and the early return below would drop the user's first prompt.
			transcript = createTranscriptState();
			id = openOrFocusTab(() => ({
				title: "New session",
				sessionPath: null,
				transcript,
				input: "",
				initializing: true,
			}));
			try {
				const st = (await window.pi.getState()) as {
					sessionFile?: string;
				} | null;
				if (st?.sessionFile) patchTab(id, { sessionPath: st.sessionFile });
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
		setRunning(true);
		void window.pi.prompt(text).catch((e: unknown) => {
			setRunning(false);
			setEngineError(e instanceof Error ? e.message : String(e));
		});
	}

	function handleStop(): void {
		void window.pi.abort();
	}

	function handleInputChange(value: string): void {
		if (!activeTab) return;
		patchTab(activeTab.id, { input: value });
	}

	// Agent status for the Agents surface. Memoized so RightPanel (memoized)
	// doesn't re-render on every transcript token during streaming - only when
	// one of these discrete values actually changes.
	const agentStatus = useMemo(
		() => ({
			engineStatus,
			running,
			model,
			thinkingLevel,
			contextPercent: contextUsage,
		}),
		[engineStatus, running, model, thinkingLevel, contextUsage],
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
							if (target.sessionPath)
								void handleSwitchSession(target.sessionPath);
						}}
						onClose={closeTab}
						onNew={() => void handleNewSession()}
					/>

					{/* Non-blocking engine error banner */}
					<AnimatePresence initial={false}>
						{engineError && (
							<motion.div
								initial={reduceMotion ? false : { opacity: 0, y: -8 }}
								animate={{ opacity: 1, y: 0 }}
								exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
								transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
								className="flex items-center gap-2 border-b border-err-500/40 bg-err-500/10 px-4 py-1.5 text-[12px] text-err-400"
							>
								<span className="min-w-0 flex-1 truncate">
									Engine failed: {engineError}
								</span>
								<button
									onClick={() => void startEngine(cwd)}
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
								transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
							>
								<div className="mx-auto max-w-[760px] px-4 py-6">
									{groups.map((g, i) =>
										g.kind === "message" ? (
											<MessageRowMemo
												key={`m-${i}`}
												group={g}
												onOpenDiff={openDiff}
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
									    the thread while the turn runs (Claude Code style) */}
									{running && (
										<div className="mt-1 mb-4 ml-8">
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
											<div className="flex flex-col items-center px-4 pt-16 text-center">
												{/* Live status: pulsing accent halo + art-word label (real state, not decoration) */}
												<div className="flex items-center gap-2.5">
													<span className="relative flex h-2.5 w-2.5 items-center justify-center">
														<span className="pi-ping absolute inset-0 rounded-full bg-accent-400/60" />
														<span className="relative h-1.5 w-1.5 rounded-full bg-accent-400" />
													</span>
													<span className="text-[16px]">
														{/* Art-word mix (same language as "pi Initializing"): hairline wide-tracked
														    "agent" + bold accent gradient "ready". No italic: the slant pushes
														    glyphs past the bg-clip-text background box and clips them. */}
														<span className="font-light tracking-[0.14em] text-ink-400">
															agent
														</span>{" "}
														<span className="inline-block bg-gradient-to-r from-accent-300 via-accent-400 to-accent-500 bg-clip-text font-bold text-transparent">
															ready
														</span>
													</span>
												</div>

												{/* Context: project · model — the environment you're about to prompt */}
												<p className="mt-5 font-mono text-[13px] text-ink-500">
													<span className="font-medium text-ink-200">
														{projectBase(cwd)}
													</span>
													<span className="mx-1.5 text-ink-600">·</span>
													<span>{modelShort(model)}</span>
												</p>

												{/* Cue */}
												<p className="mt-9 text-[12px] text-ink-600">
													Type a prompt to begin
												</p>
											</div>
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
												: {
														type: "spring",
														stiffness: 480,
														damping: 36,
														mass: 0.8,
													}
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
									running={running}
									onStop={handleStop}
									disabled={!engineReady}
								/>
							</div>
						</div>
					) : (
						<HomePage engineReady={engineReady}>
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
					/>
				</ResizablePanel>
			</div>

			{/* Bottom status bar */}
			<StatusBar
				engineStatus={engineStatus}
				contextUsage={contextUsage}
				onRetry={() => void startEngine(cwd)}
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
						authStatus={authStatus}
						onRefreshAuth={refreshAuth}
						diffWrap={diffWrap}
						onDiffWrapChange={setDiffWrap}
						lang={lang}
						onLangChange={setLangState}
					/>
				)}
			</AnimatePresence>
		</div>
	);
}

/** Last path segment (Windows \\ or Unix / aware); roots and "~" stay as-is. */
function projectBase(dir: string): string {
	const trimmed = dir.replace(/[\\/]+$/, "");
	if (!trimmed) return dir;
	const idx = Math.max(trimmed.lastIndexOf("/"), trimmed.lastIndexOf("\\"));
	return idx < 0 ? trimmed : trimmed.slice(idx + 1);
}

/** "provider/id" -> "id (provider)". */
function modelShort(composite: string): string {
	if (!composite) return "no model";
	const slash = composite.indexOf("/");
	if (slash <= 0) return composite;
	return `${composite.slice(slash + 1)} (${composite.slice(0, slash)})`;
}
