// Session-persistence smoke: verifies sessions actually persist to disk and
// switch correctly. Uses real prompts (tiny LLM cost) so entries get written.
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { readdirSync, readFileSync } from "node:fs";
import { RpcClient } from "@earendil-works/pi-coding-agent";

const indexUrl = import.meta.resolve("@earendil-works/pi-coding-agent");
const pkgRoot = dirname(dirname(fileURLToPath(indexUrl)));
const cliPath = join(pkgRoot, "dist/cli.js");

const client = new RpcClient({ cwd: process.cwd(), cliPath });

async function promptOnce(message) {
  const done = client.waitForIdle(120000);
  await client.prompt(message);
  await done;
}

async function main() {
  await client.start();

  const s1 = await client.getState();
  await promptOnce("Reply with exactly: alpha");
  const f1 = s1.sessionFile;
  console.log("session A file:", f1);

  await client.newSession();
  const s2 = await client.getState();
  await promptOnce("Reply with exactly: beta");
  const f2 = s2.sessionFile;
  console.log("session B file:", f2);

  // Both should now exist on disk with content.
  const aOnDisk = readFileSync(f1, "utf8");
  const bOnDisk = readFileSync(f2, "utf8");
  console.log("A persisted:", aOnDisk.length > 0, "| B persisted:", bOnDisk.length > 0);
  console.log("A has alpha:", aOnDisk.includes("alpha"), "| B has beta:", bOnDisk.includes("beta"));

  // Switch back to A and verify it's the active session.
  await client.switchSession(f1);
  const sBack = await client.getState();
  console.log("switched back to A:", sBack.sessionFile === f1);

  // Sidebar-style enumeration: list jsonl files in the session dir.
  const dir = dirname(f1);
  const files = readdirSync(dir).filter((f) => f.endsWith(".jsonl"));
  console.log("jsonl files in dir:", files.length);

  const ok =
    aOnDisk.length > 0 && bOnDisk.length > 0 && aOnDisk.includes("alpha") && bOnDisk.includes("beta") &&
    sBack.sessionFile === f1 && files.length >= 2;
  console.log(ok ? "SESSION PERSIST OK" : "SESSION PERSIST MISMATCH");
  await client.stop();
  process.exit(ok ? 0 : 1);
}

await main().catch((err) => {
  console.error("SESSION PERSIST FAIL:", err);
  process.exit(1);
});