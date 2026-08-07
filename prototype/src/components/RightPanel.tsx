import { IconX, IconFileDiff, IconTerminal2, IconFolder, IconPlus, IconGlobe, IconChevronRight } from "@tabler/icons-react";

export interface RightTab {
  id: string;
  kind: "diff" | "terminal" | "files" | "browser";
  path?: string;
}

interface Props {
  tabs: RightTab[];
  activeTab: string | null;
  onActivate: (id: string) => void;
  onClose: (id: string) => void;
  onAddSurface: (kind: "browser" | "terminal") => void;
}

const TAB_ICON: Record<RightTab["kind"], React.JSX.Element> = {
  diff: <IconFileDiff size={13} />,
  terminal: <IconTerminal2 size={13} />,
  files: <IconFolder size={13} />,
  browser: <IconGlobe size={13} />,
};

function DiffSurface({ path }: { path: string }): React.JSX.Element {
  return (
    <div className="flex-1 overflow-auto p-3">
      <div className="mb-3 flex items-center gap-3 rounded-md bg-neutral-900/60 px-3 py-1.5 font-mono text-[11px]">
        <span className="text-emerald-400">+3</span>
        <span className="text-red-400">−2</span>
        <span className="ml-auto text-neutral-500">{path}</span>
      </div>
      <pre className="font-mono text-[12px] leading-relaxed">
        <code>
          <span className="block text-neutral-500">@@ -39,7 +39,8 @@ describe("auth", () =&gt;</span>
          <span className="block text-neutral-400">  it("logs in with valid credentials", async () =&gt; {"{"}</span>
          <span className="block pl-4 text-neutral-400">  const spy = vi.spyOn(auth, "login")</span>
          <span className="block bg-red-950/40 pl-4 text-red-300">-  await waitFor(() =&gt; expect(spy).toHaveBeenCalled(), {"{ "}timeout: 500 {"}"})</span>
          <span className="block bg-emerald-950/40 pl-4 text-emerald-300">+  vi.useFakeTimers()</span>
          <span className="block bg-emerald-950/40 pl-4 text-emerald-300">+  await initAuthProvider()</span>
          <span className="block bg-emerald-950/40 pl-4 text-emerald-300">+  await waitFor(() =&gt; expect(spy).toHaveBeenCalled(), {"{ "}timeout: 5000 {"}"})</span>
          <span className="block bg-emerald-950/40 pl-4 text-emerald-300">+  vi.useRealTimers()</span>
          <span className="block pl-4 text-neutral-400">{"}"})</span>
        </code>
      </pre>
    </div>
  );
}

function TerminalSurface(): React.JSX.Element {
  const lines = [
    { prompt: "❯", cmd: "npx vitest run tests/auth.test.ts", out: null },
    { prompt: null, cmd: null, out: "✓ auth.test.ts (5 tests) 1.2s" },
    { prompt: null, cmd: null, out: "  ✓ logs in with valid credentials" },
    { prompt: null, cmd: null, out: "  ✓ rejects invalid password" },
    { prompt: null, cmd: null, out: "  ✓ handles expired token refresh" },
    { prompt: "❯", cmd: "", out: null },
  ];
  return (
    <div className="flex-1 overflow-auto bg-[#0a0c0f] p-3 font-mono text-[12px]">
      {lines.map((l, i) =>
        l.out !== null ? (
          <div key={i} className="text-neutral-400">
            {l.out}
          </div>
        ) : (
          <div key={i} className="text-neutral-200">
            <span className="mr-2 text-emerald-400">{l.prompt}</span>
            {l.cmd}
          </div>
        ),
      )}
      <span className="inline-block h-3.5 w-[2px] animate-pulse bg-neutral-500 align-middle" />
    </div>
  );
}

function FilesSurface(): React.JSX.Element {
  const files = [
    { path: "src/auth.ts", type: "M" },
    { path: "tests/auth.test.ts", type: "M" },
    { path: "src/utils/token.ts", type: "A" },
  ];
  return (
    <div className="flex-1 overflow-auto p-3">
      {files.map((f) => (
        <div key={f.path} className="flex items-center gap-2 rounded px-2 py-1.5 hover:bg-neutral-800/40">
          <span className="font-mono text-[11px] text-amber-400">{f.type}</span>
          <span className="font-mono text-[12px] text-neutral-300">{f.path}</span>
        </div>
      ))}
    </div>
  );
}

function BrowserSurface(): React.JSX.Element {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6">
      <IconGlobe size={28} className="text-neutral-700" />
      <div className="text-[12px] text-neutral-500">Browser preview</div>
      <div className="text-[11px] text-neutral-600">App previews will appear here (placeholder)</div>
    </div>
  );
}

/**
 * t3code RightPanelTabs pattern: right panel is a set of tabbed surfaces.
 * Diff / terminal / files can be open simultaneously, switch via tabs.
 */
export function RightPanel({ tabs, activeTab, onActivate, onClose, onAddSurface }: Props): React.JSX.Element {
  const active = tabs.find((t) => t.id === activeTab) ?? tabs[0];

  return (
    <aside className="flex w-[440px] shrink-0 flex-col border-l border-neutral-800 bg-[#0f1115]">
      {/* Tab bar */}
      <div className="flex items-center border-b border-neutral-800 bg-[#0d0f13]">
        {tabs.map((t) => (
          <div
            key={t.id}
            onClick={() => onActivate(t.id)}
            className={`group flex cursor-pointer items-center gap-1.5 border-r border-neutral-800 px-3 py-2 text-[11px] transition-colors ${
              t.id === active?.id ? "bg-[#0f1115] text-neutral-200" : "text-neutral-500 hover:text-neutral-300"
            }`}
          >
            <span className={t.id === active?.id ? "text-emerald-400" : ""}>{TAB_ICON[t.kind]}</span>
            <span className="max-w-[120px] truncate">{t.kind === "diff" ? (t.path ?? "diff").split("/").pop() : t.kind}</span>
            <button
              onClick={(e) => {
                e.stopPropagation();
                onClose(t.id);
              }}
              className="rounded p-0.5 text-neutral-600 opacity-0 transition-opacity group-hover:opacity-100 hover:text-neutral-300"
            >
              <IconX size={11} />
            </button>
          </div>
        ))}
        <button className="ml-auto flex items-center gap-1 px-3 py-2 text-[11px] text-neutral-500 hover:text-neutral-300">
          <IconPlus size={12} /> Add
        </button>
      </div>

      {/* Active surface, or placeholder bars when empty */}
      {tabs.length === 0 ? (
        <div className="flex flex-1 flex-col gap-2 p-3">
          <div className="px-1 text-[10px] font-medium tracking-widest text-neutral-600 uppercase">
            Surfaces
          </div>
          {/* Placeholder bars: browser + terminal */}
          <button
            onClick={() => onAddSurface("browser")}
            className="group flex items-center gap-2.5 rounded-lg border border-neutral-800 px-3 py-2.5 text-left transition-colors hover:border-neutral-600 hover:bg-neutral-800/30"
          >
            <IconGlobe size={15} className="shrink-0 text-neutral-500" />
            <span className="flex-1">
              <span className="block text-[12px] font-medium text-neutral-200">Browser</span>
              <span className="block text-[11px] text-neutral-600">Preview the app the agent is building</span>
            </span>
            <IconChevronRight size={13} className="text-neutral-600 transition-transform group-hover:translate-x-0.5" />
          </button>
          <button
            onClick={() => onAddSurface("terminal")}
            className="group flex items-center gap-2.5 rounded-lg border border-neutral-800 px-3 py-2.5 text-left transition-colors hover:border-neutral-600 hover:bg-neutral-800/30"
          >
            <IconTerminal2 size={15} className="shrink-0 text-neutral-500" />
            <span className="flex-1">
              <span className="block text-[12px] font-medium text-neutral-200">Terminal</span>
              <span className="block text-[11px] text-neutral-600">Run and inspect shell commands</span>
            </span>
            <IconChevronRight size={13} className="text-neutral-600 transition-transform group-hover:translate-x-0.5" />
          </button>
        </div>
      ) : active?.kind === "diff" ? (
        <DiffSurface path={active.path ?? ""} />
      ) : active?.kind === "terminal" ? (
        <TerminalSurface />
      ) : active?.kind === "files" ? (
        <FilesSurface />
      ) : active?.kind === "browser" ? (
        <BrowserSurface />
      ) : null}
    </aside>
  );
}