import { useState } from "react";
import {
  IconLayoutSidebarLeftExpand,
  IconLayoutSidebarLeftCollapse,
  IconLayoutSidebarRightExpand,
  IconLayoutSidebarRightCollapse,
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
    <div className="flex h-full flex-col bg-[#0d0f13] text-neutral-200">
      <div className="flex min-h-0 flex-1">
        {/* Left sidebar (collapsible) */}
        {!leftCollapsed && (
          <SessionSidebar
            activeId={activeTabId ?? ""}
            onSelect={openSession}
            onNewSession={() => openSession(MOCK_SESSIONS[0]!)}
            onOpenSettings={() => setSettingsOpen(true)}
          />
        )}
        {leftCollapsed && (
          <div className="flex w-9 shrink-0 flex-col items-center border-r border-neutral-800 bg-[#0f1115] py-2">
            <button
              onClick={() => setLeftCollapsed(false)}
              className="flex h-7 w-7 items-center justify-center rounded-md text-neutral-500 transition-colors hover:bg-neutral-800 hover:text-neutral-200"
              title="Expand sidebar"
              aria-pressed={false}
            >
              <IconLayoutSidebarLeftExpand size={14} />
            </button>
            <div className="mt-1 h-px w-4 bg-neutral-800" />
            <span className="mt-1 text-[9px] tracking-widest text-neutral-700 uppercase" style={{ writingMode: "vertical-rl" }}>
              Sessions
            </span>
          </div>
        )}

        {/* Center: tabs + message stream */}
        <main className="relative flex min-w-0 flex-1 flex-col">
          {/* Tab bar (t3code thread tabs) */}
          <div className="flex items-center border-b border-neutral-800 bg-[#0f1115]">
            {/* Sidebar toggle (t3code SidebarTrigger) — always visible at the left edge */}
            <button
              onClick={() => setLeftCollapsed((v) => !v)}
              className="flex h-8 w-8 shrink-0 items-center justify-center border-r border-neutral-800 text-neutral-500 transition-colors hover:bg-neutral-800 hover:text-neutral-200"
              title={leftCollapsed ? "Expand sidebar" : "Collapse sidebar"}
              aria-pressed={!leftCollapsed}
            >
              {leftCollapsed ? <IconLayoutSidebarLeftExpand size={14} /> : <IconLayoutSidebarLeftCollapse size={14} />}
            </button>
            {/* Open picker (t3code OpenInPicker) */}
            <div className="flex shrink-0 items-center border-r border-neutral-800 px-2">
              <OpenMenu
                cwd={
                  MOCK_PROJECTS.find((p) => p.sessions.some((s) => s.id === activeTabId))?.cwd ??
                  "D:\\WorkSpace\\Project\\demo"
                }
              />
            </div>
            {tabs.map((t) => {
              const s = MOCK_SESSIONS.find((x) => x.id === t.sessionId);
              return (
                <div
                  key={t.sessionId}
                  onClick={() => setActiveTabId(t.sessionId)}
                  className={`group flex cursor-pointer items-center gap-1.5 border-r border-neutral-800 px-3 py-2 text-[12px] transition-colors ${
                    t.sessionId === activeTabId ? "bg-[#0d0f13] text-neutral-100" : "text-neutral-500 hover:text-neutral-300"
                  }`}
                >
                  <span className="max-w-[140px] truncate">{s?.title ?? t.sessionId}</span>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      closeTab(t.sessionId);
                    }}
                    className="rounded p-0.5 text-neutral-600 opacity-0 transition-opacity group-hover:opacity-100 hover:text-neutral-200"
                  >
                    ✕
                  </button>
                </div>
              );
            })}
            <div className="flex-1" />
            <button
              onClick={() => setRightCollapsed((v) => !v)}
              className="flex h-8 w-8 shrink-0 items-center justify-center border-l border-neutral-800 text-neutral-500 hover:bg-neutral-800 hover:text-neutral-200"
              title={rightCollapsed ? "Expand right panel" : "Collapse right panel"}
              aria-pressed={!rightCollapsed}
            >
              {rightCollapsed ? <IconLayoutSidebarRightExpand size={14} /> : <IconLayoutSidebarRightCollapse size={14} />}
            </button>
          </div>

          {/* Content: active session or home */}
          {activeSession ? (
            <>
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
                    className="pointer-events-auto flex items-center gap-1.5 rounded-full border border-neutral-800 bg-[#0f1115]/90 px-3 py-1.5 text-[11px] text-neutral-400 shadow-lg transition-colors hover:border-neutral-600 hover:text-neutral-200"
                    onClick={() => document.querySelector(".overflow-y-auto")?.scrollTo({ top: 999999, behavior: "smooth" })}
                  >
                    <span>↓</span> Scroll to end
                  </button>
                </div>
              </div>

              {/* Overlay composer */}
              <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20">
                <Composer
                  model={model}
                  onOpenModelPicker={() => setModelPickerOpen(true)}
                />
              </div>
            </>
          ) : (
            <HomePage onNewSession={startSession} />
          )}
        </main>

        {/* Right panel (collapsible; empty state shows browser/terminal bars) */}
        {!rightCollapsed && (
          <RightPanel
            tabs={rightTabs}
            activeTab={activeRightTab}
            onActivate={setActiveRightTab}
            onClose={closeRightTab}
            onAddSurface={addRightSurface}
          />
        )}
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