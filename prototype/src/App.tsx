import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  IconLayoutSidebarLeftExpand,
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

interface OpenTab {
  sessionId: string;
}

export default function App(): React.JSX.Element {
  // Tabs: multiple sessions can be open at once (t3code thread-tab concept).
  const [tabs, setTabs] = useState<OpenTab[]>([]);
  const [activeTabId, setActiveTabId] = useState<string | null>(null);

  const [model, setModel] = useState(MOCK_MODELS[0].id);
  const [thinkingLevel, setThinkingLevel] = useState("medium");
  const [contextUsed, setContextUsed] = useState(43);
  const [modelPickerOpen, setModelPickerOpen] = useState(false);

  const [rightTabs, setRightTabs] = useState<{ id: string; kind: "diff" | "terminal" | "files" | "browser"; path?: string }[]>([]);
  const [activeRightTab, setActiveRightTab] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);

  // Collapsible sidebars (top collapse buttons)
  const [leftCollapsed, setLeftCollapsed] = useState(false);
  const [rightCollapsed, setRightCollapsed] = useState(false);

  const activeSession = tabs.find((t) => t.sessionId === activeTabId)
    ? MOCK_SESSIONS.find((s) => s.id === activeTabId)
    : undefined;

  function openSession(s: MockSession): void {
    // If already open, just activate.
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

  function addRightSurface(kind: "browser" | "terminal"): void {
    const id = `${kind}:${Date.now()}`;
    setRightTabs((prev) => [...prev, { id, kind }]);
    setActiveRightTab(id);
    setRightCollapsed(false);
  }

  return (
    <div className="flex h-full flex-col bg-ink-950 text-ink-200">
      <div className="flex min-h-0 flex-1">
        {/* Left sidebar (collapsible + drag-resizable) */}
        <AnimatePresence initial={false}>
          {leftCollapsed ? (
            <motion.div
              key="rail-left"
              initial={{ width: 0, opacity: 0 }}
              animate={{ width: 36, opacity: 1 }}
              exit={{ width: 0, opacity: 0 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="flex shrink-0 flex-col items-center overflow-hidden border-r border-ink-700 bg-ink-900 py-2"
            >
              <button
                onClick={() => setLeftCollapsed(false)}
                className="flex h-7 w-7 items-center justify-center rounded-md text-ink-500 transition-colors hover:bg-ink-700 hover:text-ink-200"
                title="Expand sidebar"
                aria-pressed={false}
              >
                <IconLayoutSidebarLeftExpand size={14} />
              </button>
              <div className="mt-1 h-px w-4 bg-ink-700" />
              <span className="mt-1 text-[9px] tracking-widest text-ink-700 uppercase" style={{ writingMode: "vertical-rl" }}>
                Sessions
              </span>
            </motion.div>
          ) : (
            <motion.div
              key="panel-left"
              initial={{ width: 0 }}
              animate={{ width: "auto" }}
              exit={{ width: 0 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="shrink-0"
            >
              <ResizablePanel
                side="left"
                collapsed={false}
                defaultWidth={256}
                minWidth={200}
                maxWidth={380}
                onCollapse={() => setLeftCollapsed(true)}
              >
                <SessionSidebar
                  activeId={activeTabId ?? ""}
                  onSelect={openSession}
                  onNewSession={() => openSession(MOCK_SESSIONS[0]!)}
                  onOpenSettings={() => setSettingsOpen(true)}
                />
              </ResizablePanel>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Center: header + tabs + message stream */}
        <main className="relative flex min-w-0 flex-1 flex-col">
          {/* Header (t3code ChatHeader): title left, actions right */}
          <header className="flex h-9 shrink-0 items-center gap-2 border-b border-ink-700 bg-ink-900 px-2">
            {/* Sidebar toggle (t3code SidebarTrigger) */}
            <button
              onClick={() => setLeftCollapsed((v) => !v)}
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-ink-500 transition-colors hover:bg-ink-700 hover:text-ink-200"
              title={leftCollapsed ? "Expand sidebar" : "Collapse sidebar"}
              aria-pressed={!leftCollapsed}
            >
              {leftCollapsed ? <IconLayoutSidebarLeftExpand size={15} /> : <IconLayoutSidebarLeftCollapse size={15} />}
            </button>

            {/* Session title (t3code: title button with menu chevron) */}
            {activeSession && (
              <div className="flex min-w-0 items-center gap-1">
                <button
                  className="flex min-w-0 items-center gap-1 rounded-md px-1.5 py-1 transition-colors hover:bg-ink-700"
                  title="Thread actions"
                >
                  <span className="truncate text-[13px] font-medium text-ink-100">{activeSession.title}</span>
                  <IconChevronDown size={12} className="shrink-0 text-ink-500" />
                </button>
              </div>
            )}

            {/* Middle spacer */}
            <div className="flex-1" />

            {/* Right actions (t3code header-actions) */}
            <div className="flex shrink-0 items-center gap-1">
              {/* Git branch badge */}
              {activeSession && (
                <button
                  className="flex h-7 items-center gap-1.5 rounded-md px-2 text-[11px] font-mono text-ink-500 transition-colors hover:bg-ink-700 hover:text-ink-200"
                  title="Git actions"
                >
                  <IconGitBranch size={13} />
                  <span>main</span>
                  <IconChevronDown size={11} className="text-ink-600" />
                </button>
              )}
              {/* Open picker (t3code OpenInPicker) */}
              <OpenMenu
                cwd={
                  MOCK_PROJECTS.find((p) => p.sessions.some((s) => s.id === activeTabId))?.cwd ??
                  "D:\\WorkSpace\\Project\\demo"
                }
              />
              {/* Model badge — opens the picker */}
              <button
                onClick={() => setModelPickerOpen(true)}
                className="flex h-7 items-center gap-1.5 rounded-md px-2 text-[11px] font-mono text-ink-500 transition-colors hover:bg-ink-700 hover:text-ink-200"
                title="Select model"
              >
                <IconBrain size={13} />
                <span className="max-w-[120px] truncate">{model}</span>
              </button>
              {/* Right panel toggle */}
              <button
                onClick={() => setRightCollapsed((v) => !v)}
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-ink-500 transition-colors hover:bg-ink-700 hover:text-ink-200"
                title={rightCollapsed ? "Expand right panel" : "Collapse right panel"}
                aria-pressed={!rightCollapsed}
              >
                {rightCollapsed ? <IconLayoutSidebarRightExpand size={15} /> : <IconLayoutSidebarRightCollapse size={15} />}
              </button>
            </div>
          </header>

          {/* Tab row (separate from header, t3code thread tabs) */}
          <div className="flex items-center border-b border-ink-700 bg-ink-950">
            {tabs.length === 0 && (
              <div className="px-3 py-1.5 text-[11px] text-ink-600">No open sessions</div>
            )}
            {tabs.map((t) => {
              const s = MOCK_SESSIONS.find((x) => x.id === t.sessionId);
              return (
                <div
                  key={t.sessionId}
                  onClick={() => setActiveTabId(t.sessionId)}
                  className={`group flex cursor-pointer items-center gap-1.5 border-r border-ink-700 px-3 py-1.5 text-[12px] transition-colors ${
                    t.sessionId === activeTabId ? "bg-ink-900 text-ink-100" : "text-ink-500 hover:bg-ink-800/50 hover:text-ink-300"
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
            <div className="flex-1" />
          </div>

          {/* Content: active session or home */}
          {activeSession ? (
            <motion.div
              key={activeSession.id}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.2 }}
              className="relative flex min-h-0 flex-1 flex-col"
            >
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
                    onClick={() => document.querySelector(".overflow-y-auto")?.scrollTo({ top: 999999, behavior: "smooth" })}
                  >
                    <span>↓</span> Scroll to end
                  </button>
                </div>

                {/* Overlay composer */}
                <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20">
                  <Composer
                    model={model}
                    onOpenModelPicker={() => setModelPickerOpen(true)}
                  />
                </div>
              </motion.div>
          ) : (
            <HomePage onNewSession={startSession} />
          )}
        </main>

        {/* Right panel (collapsible + drag-resizable; empty state shows browser/terminal bars) */}
        <AnimatePresence initial={false}>
          {!rightCollapsed && (
            <motion.div
              key="panel-right"
              initial={{ width: 0 }}
              animate={{ width: "auto" }}
              exit={{ width: 0 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="shrink-0"
            >
              <ResizablePanel
                side="right"
                collapsed={false}
                defaultWidth={440}
                minWidth={300}
                maxWidth={640}
                onCollapse={() => setRightCollapsed(true)}
              >
                <RightPanel
                  tabs={rightTabs}
                  activeTab={activeRightTab}
                  onActivate={setActiveRightTab}
                  onClose={closeRightTab}
                  onAddSurface={addRightSurface}
                />
              </ResizablePanel>
            </motion.div>
          )}
        </AnimatePresence>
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