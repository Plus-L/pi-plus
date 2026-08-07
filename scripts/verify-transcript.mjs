// Verify frontend transcript.ts rendering logic against a real event sequence.
// Mirrors what the renderer does with each JsonAgentSessionEvent.
import { buildTranscript } from "../src/renderer/src/transcript.ts";

// Captured from a real deepseek prompt run ("Reply with exactly: OK").
const realEvents = [
  { type: "message_start", message: { role: "user", content: [{ type: "text", text: "Reply with exactly: OK" }] } },
  { type: "message_end", message: { role: "user", content: [{ type: "text", text: "Reply with exactly: OK" }] } },
  {
    type: "message_update",
    assistantMessageEvent: { type: "text_start", contentIndex: 0, partial: { role: "assistant" } },
  },
  {
    type: "message_update",
    assistantMessageEvent: { type: "text_delta", contentIndex: 0, delta: "OK", partial: { role: "assistant" } },
  },
  {
    type: "message_update",
    assistantMessageEvent: { type: "text_end", contentIndex: 0, content: "OK", partial: { role: "assistant" } },
  },
  { type: "message_end", message: { role: "assistant", content: [{ type: "text", text: "OK" }] } },
  { type: "agent_end", messages: [] },
  { type: "agent_settled" },
];

const t = buildTranscript(realEvents);
console.log("blocks:");
for (const b of t.blocks) {
  if (b.kind === "message") console.log(`  [${b.role}] ${JSON.stringify(b.text)} streaming=${b.streaming}`);
  else console.log(`  [${b.kind}] ${b.type}`);
}
const ok =
  t.blocks.length === 2 &&
  t.blocks[0].kind === "message" && t.blocks[0].role === "user" &&
  t.blocks[1].kind === "message" && t.blocks[1].role === "assistant" && t.blocks[1].text === "OK" && !t.blocks[1].streaming;
console.log(ok ? "TRANSCRIPT RENDER OK" : "TRANSCRIPT RENDER MISMATCH");
process.exit(ok ? 0 : 1);