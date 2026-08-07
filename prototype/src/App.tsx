import { useState } from "react";
import {
  IconLayoutSidebarLeftCollapse,
  IconLayoutSidebarRightExpand,
  IconLayoutSidebarRightCollapse,
  IconChevronDown,
  IconGitBranch,
  IconBrain,
  IconX,
} from "@tabler/icons-react";
import {
  MOCK_MODEL_OPTIONS,
  MOCK_MODELS,
  MOCK_PROJECTS,
  MOCK_SESSIONS,
  type MockSession,
} from "./mock";
import { SessionSidebar } from "./components/SessionSidebar";
import { MessageRow } from "./components/MessageRow";
import { Composer } from "./components/Composer";
import { RightPanel } from "./components/RightPanel";
import { StatusBar } from "./components/StatusBar";
import { HomePage } from "./components/HomePage";
import { SettingsOverlay } from "./components/SettingsOverlay";
import { ModelPicker } from "./components/ModelPicker";
import { OpenMenu } from "./components/OpenMenu";
import { ResizablePanel } from "./components/ResizablePanel";

export default function App(): React.JSX.Element {
  // Tabs: multiple sessions can be open at once (t3code thread-tab concept).
  const [tabs, setTabs] = useState<{ sessionId: string }[]>([]);
  const [activeTabId, setActiveTabId] = useState<string | null>(null);

  const [model, setModel] = useState(MOCK_MODELS[0].id);
  const [thinkingLevel, setThinkingLevel] = useState("medium");
  const [contextUsed, setContextUsed] = useState(43);
  const [modelPickerOpen, setModelPickerOpen] = useState(false);

  const [rightTabs, setRightTabs] = useState<
    { id: string; kind: "diff" | "terminal" | "files" | "browser" | "agents"; path?: string }[]
  >([]);
  const [activeRightTab, setActiveRightTab] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);

  // Collapsible sidebars
  const [leftCollapsed, setLeftCollapsed] = useState(false);
  const [rightCollapsed, setRightCollapsed] = useState(false);

  const activeSession = tabs.find((t) => t.sessionId === activeTabId)
    ? MOCK_SESSIONS.find((s) => s.id === activeTabId)
    : undefined;

  function openSession(s: MockSession): void {
    if (tabs.some((t) => t.sessionId === s.id)) {
      setActiveTabId(s.id);
      return;
    }
    setTabs((prev) => [...prev, { sessionId: s.id }]);
    setActiveTabId(s.id);
  }

  function closeTab(id: string): void {
    setTabs((prev) => {
      const next = prev.filter((t) => t.sessionId !== id);
      if (activeTabId === id) {
        setActiveTabId(next.length > 0 ? next[next.length - 1]!.sessionId : null);
      }
      return next;
    });
  }

  function startSession(_cwd: string): void {
    openSession(MOCK_SESSIONS[0]!);
  }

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

  function addRightSurface(kind: "browser" | "terminal" | "files" | "diff" | "agents"): void {
    const id = `${kind}:${Date.now()}`;
    setRightTabs((prev) => [...prev, { id, kind }]);
    setActiveRightTab(id);
    setRightCollapsed(false);
  }

  const activeCwd =
    MOCK_PROJECTS.find((p) => p.sessions.some((s) => s.id === activeTabId))?.cwd ?? "D:\\WorkSpace\\Project\\demo";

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
            activeId={activeTabId ?? ""}
            onSelect={openSession}
            onNewSession={() => openSession(MOCK_SESSIONS[0]!)}
            onOpenSettings={() => setSettingsOpen(true)}
          />
        </ResizablePanel>

        {/* Center: header (with tabs) + message stream */}
        <main className="relative flex min-w-0 flex-1 flex-col">
          {/* Header: sidebar toggle + tabs + right actions (t3code ChatHeader) */}
          <header className="flex h-9 shrink-0 items-center gap-1 border-b border-ink-700 bg-ink-900 px-1.5">
            {/* Left sidebar toggle */}
            {!leftCollapsed && (
              <button
                onClick={() => setLeftCollapsed(true)}
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-ink-500 transition-colors hover:bg-ink-700 hover:text-ink-200"
                title="Collapse sidebar"
              >
                <IconLayoutSidebarLeftCollapse size={15} />
              </button>
            )}

            {/* Session tabs — live in the top bar (t3code thread tabs) */}
            <div className="flex min-w-0 flex-1 items-center overflow-x-auto">
              {tabs.length === 0 && (
                <span className="px-2 text-[11px] text-ink-600">No open sessions</span>
              )}
              {tabs.map((t) => {
                const s = MOCK_SESSIONS.find((x) => x.id === t.sessionId);
                return (
                  <div
                    key={t.sessionId}
                    onClick={() => setActiveTabId(t.sessionId)}
                    className={`group flex shrink-0 cursor-pointer items-center gap-1.5 rounded-md px-2 py-1 text-[12px] transition-colors ${
                      t.sessionId === activeTabId
                        ? "bg-ink-800 text-ink-100"
                        : "text-ink-500 hover:bg-ink-800/50 hover:text-ink-300"
                    }`}
                  >
                    <span className="max-w-[140px] truncate">{s?.title ?? t.sessionId}</span>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        closeTab(t.sessionId);
                      }}
                      className="rounded p-0.5 text-ink-600 opacity-0 transition-opacity group-hover:opacity-100 hover:text-ink-200"
                    >
                      <IconX size={11} />
                    </button>
                  </div>
                );
              })}
            </div>

            {/* Right actions */}
            <div className="flex shrink-0 items-center gap-0.5">
              {/* Git branch badge */}
              {activeSession && (
                <button
                  className="flex h-7 items-center gap-1 rounded-md px-2 text-[11px] font-mono text-ink-500 transition-colors hover:bg-ink-700 hover:text-ink-200"
                  title="Git actions"
                >
                  <IconGitBranch size={13} />
                  <span className="hidden sm:inline">main</span>
                  <IconChevronDown size={11} className="text-ink-600" />
                </button>
              )}
              {/* Open picker */}
              <OpenMenu cwd={activeCwd} />
              {/* Model badge */}
              <button
                onClick={() => setModelPickerOpen(true)}
                className="flex h-7 items-center gap-1 rounded-md px-2 text-[11px] font-mono text-ink-500 transition-colors hover:bg-ink-700 hover:text-ink-200"
                title="Select model"
              >
                <IconBrain size={13} />
                <span className="hidden max-w-[120px] truncate md:inline">{model}</span>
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

          {/* Content: active session or home */}
          {activeSession ? (
            <div className="relative flex min-h-0 flex-1 flex-col">
              <div className="flex-1 overflow-y-auto pb-32">
                <div className="mx-auto max-w-[760px] px-4 py-6">
                  {activeSession.messages.map((m) => (
                    <MessageRow key={m.id} message={m} onOpenDiff={openDiff} />
                  ))}
                </div>
              </div>

              {/* scroll-to-end pill */}
              <div className="pointer-events-none absolute inset-x-0 bottom-24 z-20 flex justify-center">
                <button
                  className="pointer-events-auto flex items-center gap-1.5 rounded-full border border-ink-700 bg-ink-900/90 px-3 py-1.5 text-[11px] text-ink-400 shadow-lg transition-colors hover:border-ink-600 hover:text-ink-200"
                  onClick={() =>
                    document.querySelector(".overflow-y-auto")?.scrollTo({ top: 999999, behavior: "smooth" })
                  }
                >
                  <span>↓</span> Scroll to end
                </button>
              </div>

              {/* Overlay composer */}
              <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20">
                <Composer model={model} onOpenModelPicker={() => setModelPickerOpen(true)} />
              </div>
            </div>
          ) : (
            <HomePage onNewSession={startSession} />
          )}
        </main>

        {/* Right panel (collapsible + drag-resizable; empty state shows browser/terminal bars) */}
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
          />
        </ResizablePanel>
      </div>

      {/* Bottom status bar */}
      <StatusBar contextUsed={contextUsed} />

      {/* Model picker dialog */}
      <ModelPicker
        open={modelPickerOpen}
        onClose={() => setModelPickerOpen(false)}
        currentModel={model}
        onSelect={setModel}
        options={MOCK_MODEL_OPTIONS}
        thinkingLevel={thinkingLevel}
        onThinkingChange={setThinkingLevel}
      />

      {/* Settings overlay */}
      {settingsOpen && <SettingsOverlay onClose={() => setSettingsOpen(false)} />}
    </div>
  );
}