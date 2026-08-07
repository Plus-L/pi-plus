import { useEffect, useRef, useState } from "react";
import type { JsonAgentSessionEvent } from "@earendil-works/pi-coding-agent";
import { applyTranscriptEvent, createTranscriptState, type TranscriptState } from "./transcript";
import { MessageBlock } from "./components/MessageBlock";
import { ToolCard } from "./components/ToolCard";

const CWD_KEY = "pi-desk:cwd";

function loadCwd(): string {
  try {
    return localStorage.getItem(CWD_KEY) ?? process.env.HOME ?? "~";
  } catch {
    return process.env.HOME ?? "~";
  }
}

export default function App(): React.JSX.Element {
  const [cwd, setCwd] = useState<string>(() => loadCwd());
  const [started, setStarted] = useState(false);
  const [input, setInput] = useState("");
  const [transcript, setTranscript] = useState<TranscriptState>(() => createTranscriptState());
  const [error, setError] = useState<string | null>(null);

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

  async function handleStart(): Promise<void> {
    setError(null);
    try {
      await window.pi.start(cwd);
      setStarted(true);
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

  return (
    <div className="flex h-full flex-col bg-[#0d1117] text-[#e6edf3]">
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
          <button
            onClick={() => void window.pi.abort()}
            className="rounded border border-[#30363d] px-3 py-1 text-xs hover:bg-[#21262d]"
          >
            Abort
          </button>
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
          <div className="mb-3 rounded border border-red-700 bg-red-950/40 px-3 py-2 text-xs text-red-300">{error}</div>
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
            <ToolCard key={i} block={block} />
          ) : (
            <div key={i} className="my-1 text-xs italic text-[#484f58]">
              {block.type}
            </div>
          ),
        )}
      </div>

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
  );
}