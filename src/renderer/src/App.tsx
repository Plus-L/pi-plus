import { useEffect, useRef, useState } from "react";
import type { JsonAgentSessionEvent } from "@earendil-works/pi-coding-agent";
import { applyTranscriptEvent, createTranscriptState, type TranscriptState } from "./transcript";
import { MessageBlock } from "./components/MessageBlock";
import { ToolCard } from "./components/ToolCard";

const CWD_KEY = "pi-desk:cwd";
const FALLBACK_CWD = "~";

function loadCwd(): string {
  try {
    const saved = localStorage.getItem(CWD_KEY);
    if (saved) return saved;
  } catch {
    /* ignore */
  }
  return FALLBACK_CWD;
}

interface SessionItem {
  path: string;
  name: string;
  updatedAt: number;
}

interface ModelItem {
  provider: string;
  id: string;
  contextWindow: number;
}

interface FileView {
  path: string;
  content: string;
  error?: string;
}

export default function App(): React.JSX.Element {
  const [cwd, setCwd] = useState<string>(() => loadCwd());
  const [started, setStarted] = useState(false);
  const [input, setInput] = useState("");
  const [transcript, setTranscript] = useState<TranscriptState>(() => createTranscriptState());
  const [error, setError] = useState<string | null>(null);
  const [sessions, setSessions] = useState<SessionItem[]>([]);
  const [currentSession, setCurrentSession] = useState<string | null>(null);
  const [models, setModels] = useState<ModelItem[]>([]);
  const [currentModel, setCurrentModel] = useState<string>("");
  const [fileView, setFileView] = useState<FileView | null>(null);

  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    return window.pi.onEvent((event: JsonAgentSessionEvent) => {
      setTranscript((prev) => {
        const next = createTranscriptState();
        next.blocks = prev.blocks.slice();
        next.assistantIndex = prev.assistantIndex;
        next.draft.byIndex = new Map(prev.draft.byIndex);
        applyTranscriptEvent(next, event);
        return next;
      });
      requestAnimationFrame(() => {
        scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
      });
    });
  }, []);

  async function refreshSessions(): Promise<void> {
    try {
      const list = await window.pi.listSessions();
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
      const st = (await window.pi.getState()) as { model?: { provider?: string; id?: string } } | null;
      const cur = st?.model;
      if (cur?.provider && cur.id) setCurrentModel(`${cur.provider}/${cur.id}`);
    } catch {
      /* ignore */
    }
  }

  async function handleSetModel(modelId: string): Promise<void> {
    const m = models.find((x) => `${x.provider}/${x.id}` === modelId);
    if (!m) return;
    try {
      await window.pi.setModel(m.provider, m.id);
      setCurrentModel(modelId);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  async function handleViewFile(path: string): Promise<void> {
    const res = await window.pi.readFile(path);
    if (res.ok) setFileView({ path, content: res.content });
    else setFileView({ path, content: "", error: res.error });
  }

  async function handleStart(): Promise<void> {
    setError(null);
    try {
      const resolved = cwd === "~" ? await window.pi.getHomeDir() : cwd;
      await window.pi.start(resolved);
      setStarted(true);
      await refreshSessions();
      await refreshModels();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  async function handleSend(): Promise<void> {
    const msg = input.trim();
    if (!msg || !started) return;
    setInput("");
    try {
      await window.pi.prompt(msg);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  async function handleNewSession(): Promise<void> {
    try {
      await window.pi.newSession();
      setTranscript(createTranscriptState());
      await refreshSessions();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  async function handleSwitchSession(sessionPath: string): Promise<void> {
    try {
      await window.pi.switchSession(sessionPath);
      setTranscript(createTranscriptState());
      setCurrentSession(sessionPath);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  function formatTime(ms: number): string {
    if (!ms) return "";
    const d = new Date(ms);
    const now = new Date();
    const sameDay = d.toDateString() === now.toDateString();
    return sameDay
      ? d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
      : d.toLocaleDateString([], { month: "short", day: "numeric" });
  }

  return (
    <div className="flex h-full bg-[#0d1117] text-[#e6edf3]">
      {/* Sidebar */}
      <aside className="flex w-56 shrink-0 flex-col border-r border-[#21262d] bg-[#0a0e14]">
        <div className="flex items-center justify-between border-b border-[#21262d] px-3 py-2">
          <span className="text-xs font-semibold uppercase tracking-wide text-[#8b949e]">Sessions</span>
          <button
            onClick={() => void handleNewSession()}
            disabled={!started}
            className="rounded px-1.5 text-sm text-[#8b949e] hover:bg-[#21262d] hover:text-[#e6edf3] disabled:opacity-40"
            title="New session"
          >
            +
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-1">
          {!started && <div className="px-2 py-1 text-xs text-[#484f58]">Start the agent to see sessions</div>}
          {sessions.map((s) => (
            <button
              key={s.path}
              onClick={() => void handleSwitchSession(s.path)}
              className={`block w-full truncate rounded px-2 py-1.5 text-left text-xs ${
                s.path === currentSession
                  ? "bg-[#1f6feb]/20 text-[#e6edf3]"
                  : "text-[#8b949e] hover:bg-[#161b22]"
              }`}
            >
              <span className="block truncate">{s.name}</span>
              <span className="block text-[10px] text-[#484f58]">{formatTime(s.updatedAt)}</span>
            </button>
          ))}
        </div>
      </aside>

      {/* Main */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Header */}
        <header className="flex items-center gap-3 border-b border-[#21262d] px-4 py-2">
          <span className="text-sm font-semibold">pi Desk</span>
          <input
            className="flex-1 rounded bg-[#161b22] px-2 py-1 text-xs text-[#8b949e] outline-none"
            value={cwd}
            onChange={(e) => {
              setCwd(e.target.value);
              try {
                localStorage.setItem(CWD_KEY, e.target.value);
              } catch {
                /* ignore */
              }
            }}
            title="Working directory"
            readOnly={started}
          />
          {started ? (
            <div className="flex items-center gap-2">
              <select
                className="max-w-[220px] rounded border border-[#30363d] bg-[#161b22] px-2 py-1 text-xs text-[#8b949e] outline-none"
                value={currentModel}
                onChange={(e) => void handleSetModel(e.target.value)}
                title="Model"
              >
                {models.map((m) => (
                  <option key={`${m.provider}/${m.id}`} value={`${m.provider}/${m.id}`}>
                    {m.id}
                  </option>
                ))}
              </select>
              <button
                onClick={() => void window.pi.abort()}
                className="rounded border border-[#30363d] px-3 py-1 text-xs hover:bg-[#21262d]"
              >
                Abort
              </button>
            </div>
          ) : (
            <button
              onClick={() => void handleStart()}
              className="rounded border border-[#238636] bg-[#1f6feb] px-3 py-1 text-xs font-medium text-white hover:bg-[#1f6feb]/80"
            >
              Start
            </button>
          )}
        </header>

        {/* Transcript */}
        <div className="flex-1 overflow-y-auto px-4 py-3" ref={scrollRef}>
          {error && (
            <div className="mb-3 rounded border border-red-700 bg-red-950/40 px-3 py-2 text-xs text-red-300">
              {error}
            </div>
          )}
          {transcript.blocks.length === 0 && (
            <div className="text-sm text-[#8b949e]">
              {started ? "Agent ready. Type a prompt to begin." : "Click Start to launch the pi agent."}
            </div>
          )}
          {transcript.blocks.map((block, i) =>
            block.kind === "message" ? (
              <MessageBlock key={i} block={block} />
            ) : block.kind === "tool" ? (
              <ToolCard key={i} block={block} onViewFile={handleViewFile} />
            ) : (
              <div key={i} className="my-1 text-xs italic text-[#484f58]">
                {block.type}
              </div>
            ),
          )}
        </div>

        {/* File viewer */}
        {fileView && (
          <div className="flex max-h-[40%] flex-col border-t border-[#21262d]">
            <div className="flex items-center justify-between px-3 py-1 text-xs text-[#8b949e]">
              <span className="truncate font-mono">{fileView.path}</span>
              <button onClick={() => setFileView(null)} className="ml-2 shrink-0 hover:text-[#e6edf3]">
                ✕
              </button>
            </div>
            {fileView.error ? (
              <div className="px-3 pb-2 text-xs text-red-400">{fileView.error}</div>
            ) : (
              <pre className="flex-1 overflow-auto bg-[#0a0e14] px-3 py-2 font-mono text-xs leading-relaxed text-[#e6edf3]">
                {fileView.content}
              </pre>
            )}
          </div>
        )}

        {/* Composer */}
        <div className="border-t border-[#21262d] p-3">
          <div className="flex items-end gap-2">
            <textarea
              className="max-h-40 flex-1 resize-none rounded border border-[#30363d] bg-[#161b22] px-3 py-2 text-sm outline-none focus:border-[#1f6feb]"
              rows={2}
              placeholder={started ? "Ask pi to do something…" : "Start the agent first"}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  void handleSend();
                }
              }}
            />
            <button
              onClick={() => void handleSend()}
              disabled={!started}
              className="rounded bg-[#1f6feb] px-4 py-2 text-sm font-medium text-white hover:bg-[#1f6feb]/80 disabled:opacity-40"
            >
              Send
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}