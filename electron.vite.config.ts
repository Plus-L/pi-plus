import { defineConfig } from "electron-vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { resolve } from "path";

// pi-coding-agent's RpcClient spawns `node <pkg>/dist/cli.js` as a CHILD
// process at runtime. That child needs pi's own node_modules to resolve its
// dependencies, so pi packages must stay external (unbundled) and be resolved
// from node_modules at runtime. electron-builder will package them.
const PI_PACKAGES = [
  "@earendil-works/pi-agent-core",
  "@earendil-works/pi-ai",
  "@earendil-works/pi-client",
  "@earendil-works/pi-coding-agent",
  "@earendil-works/pi-protocol",
];

export default defineConfig({
  main: {
    build: {
      rollupOptions: {
        external: ["electron", ...PI_PACKAGES],
      },
    },
  },
  preload: {
    build: {
      rollupOptions: {
        external: ["electron"],
        output: {
          // Preload scripts must be CJS in Electron; force .js output even
          // though the package is ESM.
          format: "cjs",
          entryFileNames: "[name].cjs",
        },
      },
    },
  },
  renderer: {
    resolve: {
      alias: {
        "@renderer": resolve("src/renderer/src"),
      },
    },
    plugins: [react(), tailwindcss()],
  },
});