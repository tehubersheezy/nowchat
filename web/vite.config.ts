import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "node:path";

// The Vite process doesn't get Node's --env-file, so load the root .env to
// keep the proxy target in sync with the server's NOWCHAT_PORT (single source
// of truth). Without this the proxy guesses a port and silently misses the API.
try {
  process.loadEnvFile(path.resolve(__dirname, "../.env"));
} catch {
  // .env optional; fall back to NOWCHAT_API_ORIGIN / default below.
}

const apiOrigin =
  process.env.NOWCHAT_API_ORIGIN ??
  `http://localhost:${process.env.NOWCHAT_PORT ?? "3001"}`;

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: { alias: { "@": path.resolve(__dirname, "./src") } },
  // Dev proxy to the nowchat server; follows NOWCHAT_PORT, or set
  // NOWCHAT_API_ORIGIN to point elsewhere.
  server: {
    proxy: {
      "/api": apiOrigin,
    },
  },
});
