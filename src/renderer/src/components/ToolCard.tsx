import type { UiBlock } from "../transcript";

const STATUS_STYLE: Record<string, string> = {
  running: "border-[#1f6feb] text-[#58a6ff]",
  done: "border-[#238636] text-[#3fb950]",
  error: "border-red-700 text-red-400",
};

function pretty(value: unknown): string {
  if (value === undefined) return "";
  try {
    const s = typeof value === "string" ? value : JSON.stringify(value, null, 2);
    return s.length > 2000 ? `${s.slice(0, 2000)}… (truncated)` : s;
  } catch {
    return String(value);
  }
}

export function ToolCard({ block }: { block: Extract<UiBlock, { kind: "tool" }> }): React.JSX.Element {
  const status = block.status;
  const style = STATUS_STYLE[status] ?? STATUS_STYLE.running!;

  return (
    <div className={`mb-2 rounded border bg-[#0d1117]/60 ${style.split(" ")[0]}`}>
      <div className={`flex items-center gap-2 px-3 py-1.5 text-xs font-medium ${style.split(" ")[1]}`}>
        <span>⚙</span>
        <span>{block.toolName}</span>
        {status === "running" && <span className="ml-auto animate-pulse">…</span>}
        <span className="ml-auto text-[#484f58]">{status}</span>
      </div>
      {block.args !== undefined && (
        <pre className="border-t border-[#21262d] whitespace-pre-wrap px-3 py-2 text-xs text-[#8b949e]">
          {prettyArgs(block.args)}
        </pre>
      )}
      {block.output !== undefined && block.output !== "" && (
        <pre className="whitespace-pre-wrap border-t border-[#21262d] px-3 py-2 font-mono text-xs text-[#e6edf3]">
          {prettyOutput(block.output)}
        </pre>
      )}
    </div>
  );
}

function prettyArgs(args: unknown): string {
  // Compact file/branch tool args into a single readable line where possible.
  if (args && typeof args === "object") {
    const a = args as Record<string, unknown>;
    const path = a.path ?? a.file ?? a.filename;
    if (typeof path === "string") return path;
  }
  return pretty(args);
}

function prettyOutput(value: unknown): string {
  const s = pretty(value);
  // If output is a tool-result style object, extract a readable summary.
  if (s.startsWith("{")) return pretty(value);
  return s;
}