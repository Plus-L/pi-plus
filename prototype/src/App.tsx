import { useState } from "react";
import { MOCK_MODELS, MOCK_SESSIONS, type MockSession } from "./mock";
import { SessionSidebar } from "./components/SessionSidebar";
import { MessageRow } from "./components/MessageRow";
import { Composer } from "./components/Composer";
import { RightPanel } from "./components/RightPanel";
import { StatusBar } from "./components/StatusBar";
import { HomePage } from "./components/HomePage";
import { SettingsOverlay } from "./components/SettingsOverlay";

export default function App(): React.JSX.Element {
  // null = no active session → HomePage
  const [activeId, setActiveId] = useState<string | null>(null);
  const [model, setModel] = useState(MOCK_MODELS[0].id);
  const [contextUsed, setContextUsed] = useState(43);
  const [rightTabs, setRightTabs] = useState<{ id: string; kind: "diff" | "terminal" | "files"; path?: string }[]>([]);
  const [activeTab, setActiveTab] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const active = MOCK_SESSIONS.find((s) => s.id === activeId);

  function startSession(_cwd: string): void {
    // HomePage → jump into the demo session so the prototype shows content.
    setActiveId(MOCK_SESSIONS[0]!.id);
    setRightTabs([]);
    setActiveTab(null);
  }

  function newSession(): void {
    setActiveId(null);
    setRightTabs([]);
    setActiveTab(null);
  }

  function selectSession(s: MockSession): void {
    setActiveId(s.id);
    setRightTabs([]);
    setActiveTab(null);
  }

  function openDiff(path: string): void {
    const id = `diff:${path}`;
    setRightTabs((prev) => (prev.some((t) => t.id === id) ? prev : [...prev, { id, kind: "diff", path }]));
    setActiveTab(id);
  }

  function closeTab(id: string): void {
    setRightTabs((prev) => {
      const next = prev.filter((t) => t.id !== id);
      if (activeTab === id) setActiveTab(next[0]?.id ?? null);
      return next;
    });
  }

  return (
    <div className="flex h-full flex-col bg-[#0d0f13] text-neutral-200">
      <div className="flex min-h-0 flex-1">
        {/* Left: sessions */}
        <SessionSidebar activeId={activeId ?? ""} onSelect={selectSession} onNewSession={newSession} />

        {/* Center */}
        <main className="relative flex min-w-0 flex-1 flex-col">
          {active ? (
            <>
              {/* Header */}
              <header className="relative z-10 flex items-center gap-3 border-b border-neutral-800 bg-[#0f1115] px-4 py-2">
                <span className="truncate text-[13px] font-medium text-neutral-200">{active.title}</span>
                <div className="ml-auto flex items-center gap-2">
                  <div className="flex items-center gap-1.5 rounded-md border border-neutral-800 bg-neutral-900/50 px-2 py-1">
                    <span className="font-mono text-[11px] text-neutral-400">{model}</span>
                  </div>
                </div>
              </header>

              {/* Message stream */}
              <div className="relative flex min-h-0 flex-1 flex-col">
                <div className="flex-1 overflow-y-auto pb-32">
                  <div className="mx-auto max-w-[760px] px-4 py-6">
                    {active.messages.map((m) => (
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
                <Composer />
              </div>
            </>
          ) : (
            <HomePage onNewSession={startSession} />
          )}
        </main>

        {/* Right: tabbed surfaces */}
        {active && rightTabs.length > 0 && (
          <RightPanel tabs={rightTabs} activeTab={activeTab} onActivate={setActiveTab} onClose={closeTab} />
        )}
      </div>

      {/* Bottom status bar */}
      <StatusBar
        model={model}
        onModelChange={setModel}
        models={MOCK_MODELS.map((m) => m.id)}
        contextUsed={contextUsed}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      {/* Settings overlay */}
      {settingsOpen && <SettingsOverlay onClose={() => setSettingsOpen(false)} />}
    </div>
  );
}