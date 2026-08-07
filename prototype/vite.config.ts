import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { resolve } from "path";

// Standalone prototype dev server: `npx vite prototype` — pure browser,
// no Electron, no pi. Mock data only.
export default defineConfig({
  root: resolve(__dirname, "."),
  plugins: [react(), tailwindcss()],
  server: {
    port: 5199,
  },
  resolve: {
    alias: {
      "@prototype": resolve(__dirname, "src"),
    },
  },
});