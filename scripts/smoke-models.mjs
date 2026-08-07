// Model-switch smoke: get_available_models + set_model round-trip.
// No LLM calls.
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { RpcClient } from "@earendil-works/pi-coding-agent";

const indexUrl = import.meta.resolve("@earendil-works/pi-coding-agent");
const pkgRoot = dirname(dirname(fileURLToPath(indexUrl)));
const cliPath = join(pkgRoot, "dist/cli.js");

const client = new RpcClient({ cwd: process.cwd(), cliPath });

async function main() {
  await client.start();

  const models = await client.getAvailableModels();
  console.log("available models:", models.length);
  for (const m of models) console.log(`  ${m.provider}/${m.id} ctx=${m.contextWindow} reasoning=${m.reasoning}`);

  const state0 = await client.getState();
  console.log("current model:", state0.model?.provider, state0.model?.id);

  // Switch to a different model if available.
  let switched = null;
  if (models.length >= 2) {
    const target = models.find((m) => `${m.provider}/${m.id}` !== `${state0.model?.provider}/${state0.model?.id}`);
    if (target) {
      switched = await client.setModel(target.provider, target.id);
      console.log("setModel ->", switched.provider, switched.id);
    }
  }

  const state1 = await client.getState();
  console.log("model after switch:", state1.model?.provider, state1.model?.id);

  const ok =
    models.length > 0 &&
    (switched === null || (state1.model?.id === switched.id && state1.model?.provider === switched.provider));
  console.log(ok ? "MODEL SWITCH OK" : "MODEL SWITCH MISMATCH");
  await client.stop();
  process.exit(ok ? 0 : 1);
}

await main().catch((err) => {
  console.error("MODEL SWITCH FAIL:", err);
  process.exit(1);
});