import {
  IconX,
  IconFileDiff,
  IconTerminal2,
  IconFolder,
  IconPlus,
  IconGlobe,
  IconChevronRight,
  IconRobot,
  IconClock,
} from "@tabler/icons-react";

export type SurfaceKind = "diff" | "terminal" | "files" | "browser" | "agents";

export interface RightTab {
  id: string;
  kind: SurfaceKind;
  path?: string;
}

interface Props {
  tabs: RightTab[];
  activeTab: string | null;
  onActivate: (id: string) => void;
  onClose: (id: string) => void;
  onAddSurface: (kind: SurfaceKind) => void;
}

const TAB_ICON: Record<SurfaceKind, React.JSX.Element> = {
  diff: <IconFileDiff size={13} />,
  terminal: <IconTerminal2 size={13} />,
  files: <IconFolder size={13} />,
  browser: <IconGlobe size={13} />,
  agents: <IconRobot size={13} />,
};

function DiffSurface({ path }: { path: string }): React.JSX.Element {
  return (
    <div className="flex-1 overflow-auto p-3">
      <div className="mb-3 flex items-center gap-3 rounded-md bg-ink-800/60 px-3 py-1.5 font-mono text-[11px]">
        <span className="text-accent-400">+3</span>
        <span className="text-red-400">−2</span>
        <span className="ml-auto text-ink-500">{path}</span>
      </div>
      <pre className="font-mono text-[12px] leading-relaxed">
        <code>
          <span className="block text-ink-500">@@ -39,7 +39,8 @@ describe("auth", () =&gt;</span>
          <span className="block text-ink-400">  it("logs in with valid credentials", async () =&gt; {"{"}</span>
          <span className="block pl-4 text-ink-400">  const spy = vi.spyOn(auth, "login")</span>
          <span className="block bg-red-950/40 pl-4 text-red-300">-  await waitFor(() =&gt; expect(spy).toHaveBeenCalled(), {"{ "}timeout: 500 {"}"})</span>
          <span className="block bg-emerald-950/40 pl-4 text-emerald-300">+  vi.useFakeTimers()</span>
          <span className="block bg-emerald-950/40 pl-4 text-emerald-300">+  await initAuthProvider()</span>
          <span className="block bg-emerald-950/40 pl-4 text-emerald-300">+  await waitFor(() =&gt; expect(spy).toHaveBeenCalled(), {"{ "}timeout: 5000 {"}"})</span>
          <span className="block bg-emerald-950/40 pl-4 text-emerald-300">+  vi.useRealTimers()</span>
          <span className="block pl-4 text-ink-400">{"}"})</span>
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
    <div className="flex-1 overflow-auto bg-ink-950 p-3 font-mono text-[12px]">
      {lines.map((l, i) =>
        l.out !== null ? (
          <div key={i} className="text-ink-400">
            {l.out}
          </div>
        ) : (
          <div key={i} className="text-ink-200">
            <span className="mr-2 text-accent-400">{l.prompt}</span>
            {l.cmd}
          </div>
        ),
      )}
      <span className="inline-block h-3.5 w-[2px] animate-pulse bg-ink-500 align-middle" />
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
        <div key={f.path} className="flex items-center gap-2 rounded px-2 py-1.5 hover:bg-ink-700/40">
          <span className="font-mono text-[11px] text-amber-400">{f.type}</span>
          <span className="font-mono text-[12px] text-ink-300">{f.path}</span>
        </div>
      ))}
    </div>
  );
}

function BrowserSurface(): React.JSX.Element {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6">
      <IconGlobe size={28} className="text-ink-700" />
      <div className="text-[12px] text-ink-500">Browser preview</div>
      <div className="text-[11px] text-ink-600">App previews will appear here (placeholder)</div>
    </div>
  );
}

/** t3code AgentsPanel: fleet view of subagents — identity + activity + metrics. */
function AgentsSurface(): React.JSX.Element {
  const agents = [
    {
      name: "reviewer",
      model: "deepseek-v4-flash",
      status: "done" as const,
      activity: "Reviewed diff: no blocking issues",
      elapsed: "12s",
      tokens: "3.2k",
    },
    {
      name: "search",
      model: "glm-5.2",
      status: "running" as const,
      activity: "▸ grep 'auth' in tests/",
      elapsed: "4s",
      tokens: "1.1k",
    },
    {
      name: "executor",
      model: "deepseek-v4-pro",
      status: "pending" as const,
      activity: "Queued — waiting for reviewer",
      elapsed: "—",
      tokens: "—",
    },
  ];

  return (
    <div className="flex-1 overflow-auto p-3">
      <div className="mb-2 px-1 text-[10px] font-medium tracking-widest text-ink-600 uppercase">Subagents</div>
      <div className="flex flex-col gap-2">
        {agents.map((a) => (
          <div key={a.name} className="rounded-lg border border-ink-700 bg-ink-900 px-3 py-2">
            {/* Identity */}
            <div className="flex items-center gap-2">
              <IconRobot size={13} className="shrink-0 text-ink-500" />
              <span className="text-[12px] font-medium text-ink-200">{a.name}</span>
              <span className="truncate font-mono text-[10px] text-ink-600">{a.model}</span>
              <span className="ml-auto flex shrink-0 items-center gap-1.5">
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    a.status === "running" ? "bg-accent-400 animate-pulse" : a.status === "done" ? "bg-accent-600" : "bg-ink-600"
                  }`}
                />
                <span className="text-[10px] text-ink-500">{a.status}</span>
              </span>
            </div>
            {/* Activity */}
            <div className="mt-1 truncate text-[11px] text-ink-400">{a.activity}</div>
            {/* Metrics */}
            <div className="mt-1.5 flex items-center gap-3 text-[10px] text-ink-600">
              <span className="flex items-center gap-1">
                <IconClock size={10} /> {a.elapsed}
              </span>
              <span>{a.tokens} tokens</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

const PLACEHOLDER_BARS: { kind: SurfaceKind; icon: React.JSX.Element; title: string; desc: string }[] = [
  { kind: "files", icon: <IconFolder size={15} />, title: "Files", desc: "Browse project files the agent touched" },
  { kind: "diff", icon: <IconFileDiff size={15} />, title: "Diff", desc: "Review code changes from the latest turn" },
  { kind: "agents", icon: <IconRobot size={15} />, title: "Agents", desc: "Monitor subagents and parallel work" },
  { kind: "browser", icon: <IconGlobe size={15} />, title: "Browser", desc: "Preview the app the agent is building" },
  { kind: "terminal", icon: <IconTerminal2 size={15} />, title: "Terminal", desc: "Run and inspect shell commands" },
];

/**
 * t3code RightPanelTabs pattern: right panel is a set of tabbed surfaces.
 * Diff / terminal / files / browser / agents can be open simultaneously.
 */
export function RightPanel({ tabs, activeTab, onActivate, onClose, onAddSurface }: Props): React.JSX.Element {
  const active = tabs.find((t) => t.id === activeTab) ?? tabs[0];

  return (
    <aside className="flex w-full shrink-0 flex-col border-l border-ink-700 bg-ink-950">
      {/* Tab bar */}
      <div className="flex items-center border-b border-ink-700 bg-ink-950">
        {tabs.map((t) => (
          <div
            key={t.id}
            onClick={() => onActivate(t.id)}
            className={`group flex cursor-pointer items-center gap-1.5 border-r border-ink-700 px-3 py-2 text-[11px] transition-colors ${
              t.id === active?.id ? "bg-ink-900 text-ink-200" : "text-ink-500 hover:text-ink-300"
            }`}
          >
            <span className={t.id === active?.id ? "text-accent-400" : ""}>{TAB_ICON[t.kind]}</span>
            <span className="max-w-[120px] truncate">
              {t.kind === "diff" ? (t.path ?? "diff").split("/").pop() : t.kind}
            </span>
            <button
              onClick={(e) => {
                e.stopPropagation();
                onClose(t.id);
              }}
              className="rounded p-0.5 text-ink-600 opacity-0 transition-opacity group-hover:opacity-100 hover:text-ink-300"
            >
              <IconX size={11} />
            </button>
          </div>
        ))}
        <button className="ml-auto flex items-center gap-1 px-3 py-2 text-[11px] text-ink-500 hover:text-ink-300">
          <IconPlus size={12} /> Add
        </button>
      </div>

      {/* Active surface, or placeholder bars when empty */}
      {tabs.length === 0 ? (
        <div className="flex flex-1 flex-col gap-2 overflow-y-auto p-3">
          <div className="px-1 text-[10px] font-medium tracking-widest text-ink-600 uppercase">Surfaces</div>
          {PLACEHOLDER_BARS.map((b) => (
            <button
              key={b.kind}
              onClick={() => onAddSurface(b.kind)}
              className="group flex items-center gap-2.5 rounded-lg border border-ink-700 bg-ink-900 px-3 py-2.5 text-left transition-colors hover:border-ink-600 hover:bg-ink-800"
            >
              <span className="shrink-0 text-ink-500">{b.icon}</span>
              <span className="flex-1">
                <span className="block text-[12px] font-medium text-ink-200">{b.title}</span>
                <span className="block text-[11px] text-ink-600">{b.desc}</span>
              </span>
              <IconChevronRight size={13} className="text-ink-600 transition-transform group-hover:translate-x-0.5" />
            </button>
          ))}
        </div>
      ) : active?.kind === "diff" ? (
        <DiffSurface path={active.path ?? ""} />
      ) : active?.kind === "terminal" ? (
        <TerminalSurface />
      ) : active?.kind === "files" ? (
        <FilesSurface />
      ) : active?.kind === "browser" ? (
        <BrowserSurface />
      ) : active?.kind === "agents" ? (
        <AgentsSurface />
      ) : null}
    </aside>
  );
}