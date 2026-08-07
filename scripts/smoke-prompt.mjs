// Real-prompt smoke: verifies the streaming assistant pipeline end-to-end.
// Uses the user's configured pi provider (real LLM call, tiny cost).
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { RpcClient } from "@earendil-works/pi-coding-agent";

const indexUrl = import.meta.resolve("@earendil-works/pi-coding-agent");
const pkgRoot = dirname(dirname(fileURLToPath(indexUrl)));
const cliPath = join(pkgRoot, "dist/cli.js");

const client = new RpcClient({ cwd: process.cwd(), cliPath });

const SUMMARY_EVENTS = new Set([
  "message_start",
  "message_update",
  "message_end",
  "tool_execution_start",
  "tool_execution_end",
  "agent_end",
  "agent_settled",
  "queue_update",
]);

async function main() {
  await client.start();
  const state = await client.getState();
  console.log("model:", JSON.stringify(state.model), "streaming:", state.isStreaming);

  const events = [];
  const unsub = client.onEvent((e) => {
    events.push(e);
    if (SUMMARY_EVENTS.has(e.type)) {
      if (e.type === "message_update") {
        const d = e.assistantMessageEvent;
        console.log(
          `  ${e.type}: ${d.type}${d.type === "text_delta" ? ` delta=${JSON.stringify(d.delta)}` : ""}`,
        );
      } else {
        console.log(`  ${e.type}`);
      }
    }
  });

  console.log("--- prompt: 'Reply with exactly: OK' ---");
  await client.prompt("Reply with exactly: OK");
  await client.waitForIdle(120000);
  unsub();

  const text = events
    .filter((e) => e.type === "message_update" && e.assistantMessageEvent.type === "text_delta")
    .map((e) => e.assistantMessageEvent.delta)
    .join("");
  console.log("--- assistant text:", JSON.stringify(text));
  console.log("REAL PROMPT OK");
  await client.stop();
  process.exit(0);
}

await main().catch((err) => {
  console.error("REAL PROMPT FAIL:", err);
  process.exit(1);
});