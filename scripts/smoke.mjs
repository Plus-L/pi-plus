// Smoke test: verify pi RpcClient pipeline works against the installed package.
// No LLM calls (no cost). Checks start, commands, available models, new session.
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { RpcClient } from "@earendil-works/pi-coding-agent";

// import.meta.resolve returns the dist/index.js URL (import condition); the
// package root is its parent's parent, where dist/cli.js lives.
const indexUrl = import.meta.resolve("@earendil-works/pi-coding-agent");
const pkgRoot = dirname(dirname(fileURLToPath(indexUrl)));
const cliPath = join(pkgRoot, "dist/cli.js");

const client = new RpcClient({ cwd: process.cwd(), cliPath });

async function main() {
  await client.start();
  console.log("RPC client started");
  console.log("cliPath:", cliPath);

  const state = await client.getState();
  console.log("getState ok:", Object.keys(state).slice(0, 8).join(","), "…");

  const models = await client.getAvailableModels();
  console.log("available models:", models.length, "first:", models[0]?.id);

  const ns = await client.newSession();
  console.log("newSession ok, cancelled =", ns.cancelled);

  // Subscribe briefly to confirm event wiring (no LLM => no assistant events, but we can stop cleanly).
  const unsub = client.onEvent((e) => {
    console.log("event:", e.type);
  });
  void unsub;

  console.log("PIPELINE OK");
  await client.stop();
  process.exit(0);
}

await main().catch((err) => {
  console.error("PIPELINE FAIL:", err);
  process.exit(1);
});