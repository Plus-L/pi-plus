import type { UiBlock } from "../transcript";

const STATUS_STYLE: Record<string, string> = {
  running: "border-[#1f6feb] text-[#58a6ff]",
  done: "border-[#238636] text-[#3fb950]",
  error: "border-red-700 text-red-400",
};

/** Extract human text from a tool result (pi returns {content:[{type:"text",text}]}). */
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

/** Compact one-line summary of tool args (file paths, commands, diffs). */
function argsSummary(args: unknown): string {
  if (typeof args === "string") return args;
  if (!args || typeof args !== "object") return "";
  const a = args as Record<string, unknown>;
  const path = a.path ?? a.file ?? a.filename ?? a.source;
  const command = a.command ?? a.cmd;
  if (typeof path === "string") return path;
  if (typeof command === "string") return command;
  if (typeof a.content === "string") return `${a.content.slice(0, 120)}${a.content.length > 120 ? "…" : ""}`;
  return JSON.stringify(args);
}

export function ToolCard({ block }: { block: Extract<UiBlock, { kind: "tool" }> }): React.JSX.Element {
  const status = block.status;
  const style = STATUS_STYLE[status] ?? STATUS_STYLE.running!;
  const [color, textColor] = style.split(" ");

  return (
    <div className={`mb-2 rounded border ${color}`}>
      <div className={`flex items-center gap-2 px-3 py-1.5 text-xs font-medium ${textColor}`}>
        <span>{block.toolName}</span>
        {block.args !== undefined && block.args !== "" && (
          <span className="truncate text-[#8b949e]">{argsSummary(block.args)}</span>
        )}
        <span className="ml-auto shrink-0">
          {status === "running" ? (
            <span className="animate-pulse">…</span>
          ) : status === "done" ? (
            <span className="text-[#3fb950]">✓</span>
          ) : (
            <span className="text-red-400">✗</span>
          )}
        </span>
      </div>
      {status !== "running" && block.output !== undefined && resultText(block.output) !== "" && (
        <pre className="whitespace-pre-wrap border-t border-[#21262d] px-3 py-2 font-mono text-xs text-[#e6edf3]">
          {resultText(block.output)}
        </pre>
      )}
    </div>
  );
}