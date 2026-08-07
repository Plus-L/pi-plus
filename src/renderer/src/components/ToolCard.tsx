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
function argsSummary(args: unknown): { text: string; path?: string } {
  if (typeof args === "string") return { text: args };
  if (!args || typeof args !== "object") return { text: "" };
  const a = args as Record<string, unknown>;
  const path = a.path ?? a.file ?? a.filename ?? a.source;
  const command = a.command ?? a.cmd;
  if (typeof path === "string") return { text: path, path };
  if (typeof command === "string") return { text: command };
  if (typeof a.content === "string") return { text: `${a.content.slice(0, 120)}${a.content.length > 120 ? "…" : ""}` };
  return { text: JSON.stringify(args) };
}

export function ToolCard({
  block,
  onViewFile,
}: {
  block: Extract<UiBlock, { kind: "tool" }>;
  onViewFile?: (path: string) => void;
}): React.JSX.Element {
  const status = block.status;
  const style = STATUS_STYLE[status] ?? STATUS_STYLE.running!;
  const [color, textColor] = style.split(" ");
  const summary = block.args !== undefined ? argsSummary(block.args) : { text: "" };

  return (
    <div className={`mb-2 rounded border ${color}`}>
      <div className={`flex items-center gap-2 px-3 py-1.5 text-xs font-medium ${textColor}`}>
        <span>{block.toolName}</span>
        {summary.text !== "" && (
          <span
            className={`truncate ${summary.path ? "cursor-pointer text-[#58a6ff] hover:underline" : "text-[#8b949e]"}`}
            title={summary.text}
            onClick={summary.path && onViewFile ? () => onViewFile(summary.path!) : undefined}
          >
            {summary.text}
          </span>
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