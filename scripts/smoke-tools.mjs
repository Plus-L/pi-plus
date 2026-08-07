// Tool-events smoke: prompts the agent to use write + bash tools, captures
// tool_execution_start/update/end events, verifies the GUI tool-card flow.
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { mkdtempSync, writeFileSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { RpcClient } from "@earendil-works/pi-coding-agent";

const indexUrl = import.meta.resolve("@earendil-works/pi-coding-agent");
const pkgRoot = dirname(dirname(fileURLToPath(indexUrl)));
const cliPath = join(pkgRoot, "dist/cli.js");

const workDir = mkdtempSync(join(tmpdir(), "pi-desk-tool-"));
const client = new RpcClient({ cwd: workDir, cliPath });

async function main() {
  await client.start();

  const tools = [];
  const events = [];
  const unsub = client.onEvent((e) => {
    events.push(e);
    if (e.type === "tool_execution_start") {
      console.log(`  TOOL START: ${e.toolName} args=${JSON.stringify(e.args)?.slice(0, 120)}`);
    } else if (e.type === "tool_execution_end") {
      console.log(`  TOOL END:   ${e.toolName} isError=${e.isError} result=${JSON.stringify(e.result)?.slice(0, 200)}`);
      tools.push({ name: e.toolName, isError: e.isError, result: e.result });
    }
  });

  console.log("--- prompt: create hello.txt and show its content ---");
  await client.prompt(
    "Create a file hello.txt containing the line 'hello from pi-desk-gui' using the write tool, then run a bash command to print its content. Do not do anything else.",
  );
  await client.waitForIdle(180000);
  unsub();

  const text = events
    .filter((e) => e.type === "message_update" && e.assistantMessageEvent.type === "text_delta")
    .map((e) => e.assistantMessageEvent.delta)
    .join("");
  console.log("--- assistant text:", JSON.stringify(text?.slice(0, 300)));

  const toolNames = tools.map((t) => t.name);
  console.log("--- tools used:", toolNames.join(", ") || "(none)");

  // Verify the file actually got written (agent really ran tools in workDir).
  let fileOk = false;
  try {
    const content = readFileSync(join(workDir, "hello.txt"), "utf8");
    fileOk = content.includes("hello from pi-desk-gui");
    console.log("--- hello.txt content:", JSON.stringify(content));
  } catch {
    console.log("--- hello.txt not found (agent may have used a different path)");
  }

  const ok = tools.length > 0 && (fileOk || toolNames.includes("bash"));
  console.log(ok ? "TOOL EVENTS OK" : "TOOL EVENTS MISMATCH");
  await client.stop();
  rmSync(workDir, { recursive: true, force: true });
  process.exit(ok ? 0 : 1);
}

await main().catch((err) => {
  console.error("TOOL EVENTS FAIL:", err);
  process.exit(1);
});