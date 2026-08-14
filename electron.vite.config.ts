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
				// node-pty is a native CJS addon with a .node binary — it must stay
				// external so Vite doesn't try to inline it. Resolved from node_modules
				// at runtime like the pi packages.
				external: ["electron", "node-pty", ...PI_PACKAGES],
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
		// WinNAT (Hyper-V / Docker Desktop / WSL2 mirrored net) dynamically reserves
		// TCP *ranges* on this machine; binding a port inside one fails with EACCES
		// (not EADDRINUSE) even though nothing is listening. Ranges drift, so any
		// fixed port can eventually collide. Diagnose with:
		//   netsh interface ipv4 show excludedportrange protocol=tcp
		// Pick a port outside those ranges, or free one via `net stop winnat &&
		// net start winnat`. electron-vite injects ELECTRON_RENDERER_URL for us.
		server: {
			port: 5174,
			strictPort: true,
		},
		plugins: [react(), tailwindcss()],
	},
});
