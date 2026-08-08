import { useEffect, useMemo, useRef, useState } from "react";
import { IconArrowDown, IconX } from "@tabler/icons-react";
import { SessionSidebar, type SessionInfo } from "./components/SessionSidebar";
import { SessionTabs, type SessionTabItem } from "./components/SessionTabs";
import { TitleBar } from "./components/TitleBar";
import { MessageRow } from "./components/MessageRow";
import { ToolCard } from "./components/ToolCard";
import { Composer } from "./components/Composer";
import {
	RightPanel,
	type RightPanelData,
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
	buildTranscriptFromMessages,
	createTranscriptState,
	groupBlocks,
	type TranscriptState,
} from "./transcript";
import type { SessionStats } from "./env";

const CWD_KEY = "pi-plus:cwd";
const RECENT_KEY = "pi-plus:recent";
const FALLBACK_CWD = "~";
const MAX_RECENT = 5;

/** One open conversation in the center tab strip (each tab = one session). */
interface ConversationTab {
	id: string;
	title: string;
	sessionPath: string | null; // null = brand-new / unsaved tab
	transcript: TranscriptState;
	input: string;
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
	const [contextUsage, setContextUsage] = useState<number | null>(null);

	const [sessions, setSessions] = useState<SessionInfo[]>([]);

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
	const [rightCollapsed, setRightCollapsed] = useState(false);
	const [rightTabs, setRightTabs] = useState<RightTab[]>([]);
	const [activeRightTab, setActiveRightTab] = useState<string | null>(null);

	const [showJumpPill, setShowJumpPill] = useState(false);

	const scrollRef = useRef<HTMLDivElement>(null);
	const startedRef = useRef(false);
	const activeTabIdRef = useRef<string | null>(null);
	activeTabIdRef.current = activeTabId;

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

	/** Add a tab (or focus it if it already exists for this session). */
	function openOrFocusTab(
		make: () => Omit<ConversationTab, "id">,
		dedupeBy?: string,
	): void {
		setTabs((prev) => {
			if (dedupeBy) {
				const existing = prev.find((t) => t.sessionPath === dedupeBy);
				if (existing) {
					setActiveTabId(existing.id);
					return prev;
				}
			}
			const tab: ConversationTab = { id: nextTabId(), ...make() };
			setActiveTabId(tab.id);
			return [...prev, tab];
		});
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
				const id = activeTabIdRef.current;
				if (id) patchTab(id, { sessionPath: st.sessionFile });
			}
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
			} | null;
			if (st?.model?.provider && st.model.id)
				setModel(`${st.model.provider}/${st.model.id}`);
			if (st?.thinkingLevel) setThinkingLevel(st.thinkingLevel);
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
			await Promise.all([refreshSessions(), refreshModels(), refreshStats()]);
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
					const next: TranscriptState = {
						blocks: t.transcript.blocks.slice(),
						assistantIndex: t.transcript.assistantIndex,
						lastAssistantMessageIndex: t.transcript.lastAssistantMessageIndex,
						draft: {
							textByIndex: new Map(t.transcript.draft.textByIndex),
							thinkingByIndex: new Map(t.transcript.draft.thinkingByIndex),
						},
					};
					applyTranscriptEvent(next, event);
					return { ...t, transcript: next };
				});
			});
			if (event.type === "agent_start") setRunning(true);
			else if (event.type === "agent_settled" || event.type === "agent_end")
				setRunning(false);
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

	function startFrom(cwdArg: string): void {
		openOrFocusTab(() => ({
			title: "New session",
			sessionPath: null,
			transcript: createTranscriptState(),
			input: "",
		}));
		void startEngine(cwdArg);
	}

	async function handleNewSession(): Promise<void> {
		try {
			await window.pi.newSession();
			openOrFocusTab(() => ({
				title: "New session",
				sessionPath: null,
				transcript: createTranscriptState(),
				input: "",
			}));
			await refreshSessions();
		} catch (e) {
			setEngineError(e instanceof Error ? e.message : String(e));
		}
	}

	async function handleSwitchSession(sessionPath: string): Promise<void> {
		try {
			await window.pi.switchSession(sessionPath);
			// Rebuild historical transcript from stored messages.
			let built: TranscriptState;
			try {
				const msgs = (await window.pi.getMessages()) as unknown[];
				built = buildTranscriptFromMessages(msgs);
			} catch {
				built = createTranscriptState();
			}
			const session = sessions.find((s) => s.path === sessionPath);
			openOrFocusTab(
				() => ({
					title: session?.name ?? "Session",
					sessionPath,
					transcript: built,
					input: "",
				}),
				sessionPath,
			);
			await Promise.all([refreshSessions(), refreshStats()]);
		} catch (e) {
			setEngineError(e instanceof Error ? e.message : String(e));
		}
	}

	function handleSend(text: string): void {
		if (!text || engineStatus !== "connected" || !activeTab) return;
		patchTab(activeTab.id, { input: "" });
		void window.pi.prompt(text).catch((e: unknown) => {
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

	// ------------------------------------------------------------------
	// Right panel (data derived from active tab's transcript)
	// ------------------------------------------------------------------

	const rightData = useMemo<RightPanelData>(() => {
		const files = new Set<string>();
		const diffs = new Map<string, string>();
		const terminalLines: { prompt?: string; text: string }[] = [];

		for (const b of transcript.blocks) {
			if (b.kind !== "tool") continue;
			const path = argsPath(b.args);
			if ((b.toolName === "edit" || b.toolName === "write") && path) {
				files.add(path);
				const out = resultText(b.output);
				if (out && !diffs.has(path)) diffs.set(path, out);
			}
			if (b.toolName === "bash" || b.toolName === "pwsh") {
				const cmd = argsCommand(b.args);
				if (cmd) terminalLines.push({ prompt: "❯", text: cmd });
				const out = resultText(b.output);
				if (out)
					out.split("\n").forEach((l) => terminalLines.push({ text: l }));
			}
		}

		return { files: Array.from(files), diffs, terminalLines };
	}, [transcript.blocks]);

	function openDiff(path: string): void {
		const id = `diff:${path}`;
		setRightTabs((prev) =>
			prev.some((t) => t.id === id)
				? prev
				: [...prev, { id, kind: "diff", path }],
		);
		setActiveRightTab(id);
		setRightCollapsed(false);
	}

	function closeRightTab(id: string): void {
		setRightTabs((prev) => {
			const next = prev.filter((t) => t.id !== id);
			if (activeRightTab === id) setActiveRightTab(next[0]?.id ?? null);
			return next;
		});
	}

	function addRightSurface(kind: SurfaceKind): void {
		const id = `${kind}:${Date.now()}`;
		setRightTabs((prev) => [...prev, { id, kind }]);
		setActiveRightTab(id);
		setRightCollapsed(false);
	}

	// ------------------------------------------------------------------
	// Render
	// ------------------------------------------------------------------

	const groups = useMemo(
		() => groupBlocks(transcript.blocks),
		[transcript.blocks],
	);
	const engineReady = engineStatus === "connected";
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
					<SessionSidebar
						activeId={currentSession ?? ""}
						onSelect={(p) => void handleSwitchSession(p)}
						onNewSession={() => void handleNewSession()}
						onOpenSettings={() => setSettingsOpen(true)}
						sessions={sessions}
					/>
				</ResizablePanel>

				{/* Center: session tabs + header + message stream */}
				<main className="relative flex min-w-0 flex-1 flex-col">
					{/* Center multi-session tab strip */}
					<SessionTabs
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
					{engineError && (
						<div className="flex items-center gap-2 border-b border-err-500/40 bg-err-500/10 px-4 py-1.5 text-[12px] text-err-400">
							<span className="min-w-0 flex-1 truncate">
								Engine failed: {engineError}
							</span>
							<button
								onClick={() => void startEngine(cwd)}
								className="shrink-0 rounded border border-err-500/50 px-2 py-0.5 text-[11px] hover:bg-err-500/20"
							>
								Retry
							</button>
							<button
								onClick={() => setEngineError(null)}
								className="shrink-0 text-err-400/70 hover:text-err-300"
							>
								<IconX size={13} />
							</button>
						</div>
					)}

					{/* Content: active session or home */}
					{hasSession ? (
						<div className="relative flex min-h-0 flex-1 flex-col">
							<div
								className="flex-1 overflow-y-auto pb-32"
								ref={scrollRef}
								onScroll={handleScroll}
							>
								<div className="mx-auto max-w-[760px] px-4 py-6">
									{groups.map((g, i) =>
										g.kind === "message" ? (
											<MessageRow
												key={`m-${i}`}
												group={g}
												onOpenDiff={openDiff}
											/>
										) : (
											<ToolCard
												key={`t-${i}`}
												tool={g.tool}
												onOpenDiff={openDiff}
											/>
										),
									)}
									{groups.length === 0 && engineReady && (
										<div className="px-2 pt-8 text-center text-[12px] text-ink-600">
											Agent ready. Type a prompt to begin.
										</div>
									)}
								</div>
							</div>

							{/* scroll-to-end pill — z-30 above composer (z-20), bottom-40 clears its height */}
							{showJumpPill && (
								<div className="pointer-events-none absolute inset-x-0 bottom-40 z-30 flex justify-center">
									<button
										className="pointer-events-auto flex items-center gap-1.5 rounded-full border border-ink-700 bg-ink-900/90 px-3 py-1.5 text-[11px] text-ink-400 shadow-lg backdrop-blur transition-colors hover:border-ink-600 hover:text-ink-200"
										onClick={jumpToLatest}
									>
										<IconArrowDown size={12} /> Jump to latest
									</button>
								</div>
							)}

							{/* Overlay composer */}
							<div className="pointer-events-none absolute inset-x-0 bottom-0 z-20">
								<Composer
									value={input}
									onChange={handleInputChange}
									model={model}
									onOpenModelPicker={() => setModelPickerOpen(true)}
									onSend={handleSend}
									running={running}
									onStop={handleStop}
									disabled={!engineReady}
								/>
							</div>
						</div>
					) : (
						<HomePage
							onNewSession={startFrom}
							recentDirs={recentDirs}
							cwd={cwd}
							engineReady={engineReady}
						/>
					)}
				</main>

				{/* Right panel (collapsible + drag-resizable) */}
				<ResizablePanel
					side="right"
					collapsed={rightCollapsed}
					onToggle={() => setRightCollapsed((v) => !v)}
					defaultWidth={440}
					minWidth={300}
					maxWidth={640}
					railLabel="Panel"
				>
					<RightPanel
						tabs={rightTabs}
						activeTab={activeRightTab}
						onActivate={setActiveRightTab}
						onClose={closeRightTab}
						onAddSurface={addRightSurface}
						data={rightData}
					/>
				</ResizablePanel>
			</div>

			{/* Bottom status bar */}
			<StatusBar
				engineStatus={engineStatus}
				contextUsage={contextUsage}
				onRetry={() => void startEngine(cwd)}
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
			{settingsOpen && (
				<SettingsOverlay onClose={() => setSettingsOpen(false)} cwd={cwd} />
			)}
		</div>
	);
}

/** Extract a path from tool args (file ops). */
function argsPath(args: unknown): string | null {
	if (!args || typeof args !== "object") return null;
	const a = args as Record<string, unknown>;
	const path = a.path ?? a.file ?? a.filename ?? a.source;
	return typeof path === "string" ? path : null;
}

/** Extract a command from tool args (bash). */
function argsCommand(args: unknown): string | null {
	if (!args || typeof args !== "object") return null;
	const a = args as Record<string, unknown>;
	const command = a.command ?? a.cmd;
	return typeof command === "string" ? command : null;
}

/** Extract human text from a tool result. */
function resultText(value: unknown): string {
	if (typeof value === "string") return value;
	if (Array.isArray(value)) {
		return value
			.filter((b) => b && typeof b === "object" && "text" in b)
			.map((b) => String((b as { text: unknown }).text))
			.join("\n");
	}
	if (value && typeof value === "object") {
		const content = (value as { content?: unknown }).content;
		if (content !== undefined) return resultText(content);
	}
	return "";
}
