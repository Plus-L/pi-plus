import { useEffect, useMemo, useRef, useState } from "react";
import {
  IconLayoutSidebarLeftCollapse,
  IconLayoutSidebarRightExpand,
  IconLayoutSidebarRightCollapse,
  IconGitBranch,
  IconChevronDown,
  IconBrain,
  IconArrowDown,
  IconX,
} from "@tabler/icons-react";
import { SessionSidebar, type SessionInfo } from "./components/SessionSidebar";
import { MessageRow } from "./components/MessageRow";
import { ToolCard } from "./components/ToolCard";
import { Composer } from "./components/Composer";
import { RightPanel, type RightPanelData, type SurfaceKind, type RightTab } from "./components/RightPanel";
import { StatusBar, type EngineStatus } from "./components/StatusBar";
import { HomePage } from "./components/HomePage";
import { SettingsOverlay } from "./components/SettingsOverlay";
import { ModelPicker, type ModelInfo } from "./components/ModelPicker";
import { OpenMenu } from "./components/OpenMenu";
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
  const next = [cwd, ...loadRecent().filter((d) => d !== cwd)].slice(0, MAX_RECENT);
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

  const [transcript, setTranscript] = useState<TranscriptState>(createTranscriptState);
  const [running, setRunning] = useState(false);

  const [models, setModels] = useState<ModelInfo[]>([]);
  const [model, setModel] = useState("");
  const [thinkingLevel, setThinkingLevel] = useState("");
  const [thinkingLevels, setThinkingLevels] = useState<string[]>([
    "off", "minimal", "low", "medium", "high", "xhigh", "max",
  ]);
  const [contextUsage, setContextUsage] = useState<number | null>(null);

  const [sessions, setSessions] = useState<SessionInfo[]>([]);
  const [currentSession, setCurrentSession] = useState<string | null>(null);

  const [input, setInput] = useState("");
  const [modelPickerOpen, setModelPickerOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [leftCollapsed, setLeftCollapsed] = useState(false);
  const [rightCollapsed, setRightCollapsed] = useState(false);
  const [rightTabs, setRightTabs] = useState<RightTab[]>([]);
  const [activeRightTab, setActiveRightTab] = useState<string | null>(null);

  const [showJumpPill, setShowJumpPill] = useState(false);

  const scrollRef = useRef<HTMLDivElement>(null);
  const startedRef = useRef(false);

  // ------------------------------------------------------------------
  // Engine lifecycle
  // ------------------------------------------------------------------

  async function refreshSessions(): Promise<void> {
    try {
      const list = await window.pi.listAllSessions();
      setSessions(list);
      const st = (await window.pi.getState()) as { sessionFile?: string } | null;
      if (st?.sessionFile) setCurrentSession(st.sessionFile);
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
      const st = state as { model?: { provider?: string; id?: string }; thinkingLevel?: string } | null;
      if (st?.model?.provider && st.model.id) setModel(`${st.model.provider}/${st.model.id}`);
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

  // Subscribe to agent events -> drive the transcript + running state.
  // Guarded: window.pi exists only inside Electron (injected by preload);
  // a bare-browser preview of the renderer should still render the UI.
  useEffect(() => {
    if (!window.pi) return;
    const unsub = window.pi.onEvent((event) => {
      setTranscript((prev) => {
        const next: TranscriptState = {
          blocks: prev.blocks.slice(),
          assistantIndex: prev.assistantIndex,
          lastAssistantMessageIndex: prev.lastAssistantMessageIndex,
          draft: {
            textByIndex: new Map(prev.draft.textByIndex),
            thinkingByIndex: new Map(prev.draft.thinkingByIndex),
          },
        };
        applyTranscriptEvent(next, event);
        return next;
      });
      if (event.type === "agent_start") setRunning(true);
      else if (event.type === "agent_settled" || event.type === "agent_end") setRunning(false);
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
    el?.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
    setShowJumpPill(false);
  }

  // ------------------------------------------------------------------
  // Session actions
  // ------------------------------------------------------------------

  function startFrom(cwdArg: string): void {
    setTranscript(createTranscriptState());
    setCurrentSession(null);
    void startEngine(cwdArg);
  }

  async function handleNewSession(): Promise<void> {
    try {
      await window.pi.newSession();
      setTranscript(createTranscriptState());
      setCurrentSession(null);
      await refreshSessions();
    } catch (e) {
      setEngineError(e instanceof Error ? e.message : String(e));
    }
  }

  async function handleSwitchSession(sessionPath: string): Promise<void> {
    try {
      await window.pi.switchSession(sessionPath);
      setCurrentSession(sessionPath);
      // Rebuild historical transcript from stored messages.
      try {
        const msgs = (await window.pi.getMessages()) as unknown[];
        setTranscript(buildTranscriptFromMessages(msgs));
      } catch {
        setTranscript(createTranscriptState());
      }
      await Promise.all([refreshSessions(), refreshStats()]);
    } catch (e) {
      setEngineError(e instanceof Error ? e.message : String(e));
    }
  }

  function handleSend(text: string): void {
    if (!text || engineStatus !== "connected") return;
    setInput("");
    void window.pi.prompt(text).catch((e: unknown) => {
      setEngineError(e instanceof Error ? e.message : String(e));
    });
  }

  function handleStop(): void {
    void window.pi.abort();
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
  // Right panel (data derived from transcript)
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
        if (out) out.split("\n").forEach((l) => terminalLines.push({ text: l }));
      }
    }

    return { files: Array.from(files), diffs, terminalLines };
  }, [transcript.blocks]);

  function openDiff(path: string): void {
    const id = `diff:${path}`;
    setRightTabs((prev) => (prev.some((t) => t.id === id) ? prev : [...prev, { id, kind: "diff", path }]));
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

  const groups = useMemo(() => groupBlocks(transcript.blocks), [transcript.blocks]);
  const engineReady = engineStatus === "connected";
  const hasSession = engineReady && (currentSession !== null || transcript.blocks.length > 0);
  const currentSessionName = sessions.find((s) => s.path === currentSession)?.name;

  return (
    <div className="flex h-full flex-col bg-ink-950 text-ink-200">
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

        {/* Center: header + message stream */}
        <main className="relative flex min-w-0 flex-1 flex-col">
          {/* Header */}
          <header className="flex h-9 shrink-0 items-center gap-1 border-b border-ink-700 bg-ink-900 px-1.5">
            {!leftCollapsed && (
              <button
                onClick={() => setLeftCollapsed(true)}
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-ink-500 transition-colors hover:bg-ink-700 hover:text-ink-200"
                title="Collapse sidebar"
              >
                <IconLayoutSidebarLeftCollapse size={15} />
              </button>
            )}

            {/* Session title */}
            <div className="flex min-w-0 flex-1 items-center px-2">
              <span className="truncate text-[12px] text-ink-300">
                {currentSessionName ?? (hasSession ? "Session" : "No open session")}
              </span>
            </div>

            {/* Right actions */}
            <div className="flex shrink-0 items-center gap-0.5">
              {engineReady && (
                <button
                  className="flex h-7 items-center gap-1 rounded-md px-2 text-[11px] font-mono text-ink-500 transition-colors hover:bg-ink-700 hover:text-ink-200"
                  title="Git actions"
                >
                  <IconGitBranch size={13} />
                  <span className="hidden sm:inline">main</span>
                  <IconChevronDown size={11} className="text-ink-600" />
                </button>
              )}
              {/* cwd badge */}
              <button
                onClick={() => void window.pi.openPath(cwd)}
                className="hidden h-7 max-w-[200px] items-center gap-1 rounded-md px-2 text-[11px] font-mono text-ink-500 transition-colors hover:bg-ink-700 hover:text-ink-200 lg:flex"
                title={cwd}
              >
                <span className="truncate">{cwd}</span>
              </button>
              <OpenMenu cwd={cwd} />
              {/* Model badge */}
              <button
                onClick={() => setModelPickerOpen(true)}
                className="flex h-7 items-center gap-1 rounded-md px-2 text-[11px] font-mono text-ink-500 transition-colors hover:bg-ink-700 hover:text-ink-200"
                title="Select model"
              >
                <IconBrain size={13} />
                <span className="hidden max-w-[120px] truncate md:inline">{model.split("/").pop() || "model"}</span>
              </button>
              {/* Right panel toggle */}
              <button
                onClick={() => setRightCollapsed((v) => !v)}
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-ink-500 transition-colors hover:bg-ink-700 hover:text-ink-200"
                title={rightCollapsed ? "Expand right panel" : "Collapse right panel"}
              >
                {rightCollapsed ? (
                  <IconLayoutSidebarRightExpand size={15} />
                ) : (
                  <IconLayoutSidebarRightCollapse size={15} />
                )}
              </button>
            </div>
          </header>

          {/* Non-blocking engine error banner */}
          {engineError && (
            <div className="flex items-center gap-2 border-b border-err-500/40 bg-err-500/10 px-4 py-1.5 text-[12px] text-err-400">
              <span className="min-w-0 flex-1 truncate">Engine failed: {engineError}</span>
              <button
                onClick={() => void startEngine(cwd)}
                className="shrink-0 rounded border border-err-500/50 px-2 py-0.5 text-[11px] hover:bg-err-500/20"
              >
                Retry
              </button>
              <button onClick={() => setEngineError(null)} className="shrink-0 text-err-400/70 hover:text-err-300">
                <IconX size={13} />
              </button>
            </div>
          )}

          {/* Content: active session or home */}
          {hasSession ? (
            <div className="relative flex min-h-0 flex-1 flex-col">
              <div className="flex-1 overflow-y-auto pb-32" ref={scrollRef} onScroll={handleScroll}>
                <div className="mx-auto max-w-[760px] px-4 py-6">
                  {groups.map((g, i) =>
                    g.kind === "message" ? (
                      <MessageRow key={`m-${i}`} group={g} onOpenDiff={openDiff} />
                    ) : (
                      <ToolCard key={`t-${i}`} tool={g.tool} onOpenDiff={openDiff} />
                    ),
                  )}
                  {groups.length === 0 && engineReady && (
                    <div className="px-2 pt-8 text-center text-[12px] text-ink-600">
                      Agent ready. Type a prompt to begin.
                    </div>
                  )}
                </div>
              </div>

              {/* scroll-to-end pill */}
              {showJumpPill && (
                <div className="pointer-events-none absolute inset-x-0 bottom-24 z-20 flex justify-center">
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
                  onChange={setInput}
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
            <HomePage onNewSession={startFrom} recentDirs={recentDirs} cwd={cwd} engineReady={engineReady} />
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
      <StatusBar engineStatus={engineStatus} contextUsage={contextUsage} onRetry={() => void startEngine(cwd)} />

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
      {settingsOpen && <SettingsOverlay onClose={() => setSettingsOpen(false)} cwd={cwd} />}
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
