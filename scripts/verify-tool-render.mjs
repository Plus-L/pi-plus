// Verify frontend transcript.ts rendering against a REAL captured event flow
// (from smoke-tools.mjs run: write + pwsh, deepseek).
import { buildTranscript, groupBlocks } from "../src/renderer/src/transcript.ts";

const realEvents = [
  { type: "message_start", message: { role: "user", content: [{ type: "text", text: "Create hello.txt…" }] } },
  { type: "message_end", message: { role: "user", content: [{ type: "text", text: "Create hello.txt…" }] } },
  {
    type: "tool_execution_start",
    toolCallId: "tc1",
    toolName: "write",
    args: { path: "C:/tmp/hello.txt", content: "hello from pi-plus" },
  },
  {
    type: "tool_execution_end",
    toolCallId: "tc1",
    toolName: "write",
    isError: false,
    result: { content: [{ type: "text", text: "Successfully wrote 22 bytes to C:/tmp/hello.txt" }] },
  },
  {
    type: "tool_execution_start",
    toolCallId: "tc2",
    toolName: "pwsh",
    args: { command: "Get-Content hello.txt" },
  },
  {
    type: "tool_execution_update",
    toolCallId: "tc2",
    toolName: "pwsh",
    partialResult: { content: [{ type: "text", text: "hello from pi-plus" }] },
  },
  {
    type: "tool_execution_end",
    toolCallId: "tc2",
    toolName: "pwsh",
    isError: false,
    result: { content: [{ type: "text", text: "hello from pi-plus" }] },
  },
  { type: "message_start", message: { role: "assistant", content: [{ type: "text", text: "Done." }] } },
  { type: "message_end", message: { role: "assistant", content: [{ type: "text", text: "Done." }] } },
  { type: "agent_end", messages: [] },
  { type: "agent_settled" },
];

const t = buildTranscript(realEvents);
console.log("blocks:");
for (const b of t.blocks) {
  if (b.kind === "message") console.log(`  [${b.role}] ${JSON.stringify(b.text)}`);
  else if (b.kind === "tool")
    console.log(`  [tool] ${b.toolName} status=${b.status} output=${JSON.stringify(b.output)?.slice(0, 80)}`);
  else console.log(`  [${b.kind}] ${b.type}`);
}

const tools = t.blocks.filter((b) => b.kind === "tool");
const writeCard = tools.find((b) => b.kind === "tool" && b.toolName === "write");
const pwshCard = tools.find((b) => b.kind === "tool" && b.toolName === "pwsh");
const writeOut = writeCard && writeCard.kind === "tool" ? writeCard.output : undefined;
const writeText =
  writeOut && typeof writeOut === "object" && Array.isArray(writeOut.content)
    ? writeOut.content.map((c) => (c && typeof c === "object" && "text" in c ? String(c.text) : "")).join("")
    : String(writeOut ?? "");

// In this real sequence the tools fired BEFORE any assistant message, so they
// are orphans (parentIndex === null) and must render as standalone cards.
const groups = groupBlocks(t.blocks);
const orphanCount = groups.filter((g) => g.kind === "tool").length;
const ok =
  tools.length === 2 &&
  writeCard?.kind === "tool" &&
  writeCard.status === "done" &&
  writeText.includes("Successfully wrote") &&
  pwshCard?.kind === "tool" &&
  pwshCard.status === "done" &&
  orphanCount === 2 &&
  writeCard.parentIndex === null &&
  pwshCard.parentIndex === null;
console.log(ok ? "TOOL RENDER OK" : "TOOL RENDER MISMATCH");
process.exit(ok ? 0 : 1);