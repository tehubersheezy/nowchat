import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "node:path";

const SN_PROXY_PREFIX = "/api/sn";

const HOP_BY_HOP = new Set([
  "connection",
  "keep-alive",
  "transfer-encoding",
  "te",
  "trailer",
  "upgrade",
  "proxy-authorization",
  "proxy-authenticate",
  "content-encoding",
  "content-length",
  // Strip the Basic-auth challenge so a ServiceNow 401 surfaces as a JSON
  // error in-app instead of triggering the browser's native "Sign in to
  // localhost" credential dialog.
  "www-authenticate",
]);

function snowProxy(): Plugin {
  return {
    name: "nowchat:snow-proxy",
    configureServer(server) {
      server.middlewares.use(SN_PROXY_PREFIX, async (req, res) => {
        const instance = req.headers["x-snow-instance"];
        if (typeof instance !== "string" || !instance) {
          res.statusCode = 400;
          res.setHeader("content-type", "application/json");
          res.end(
            JSON.stringify({
              error: "Missing or invalid X-Snow-Instance header",
            }),
          );
          return;
        }

        let target: URL;
        try {
          const base = instance.replace(/\/$/, "");
          target = new URL((req.url ?? "/").replace(/^\//, ""), `${base}/`);
        } catch (err) {
          res.statusCode = 400;
          res.setHeader("content-type", "application/json");
          res.end(
            JSON.stringify({ error: `Invalid instance URL: ${String(err)}` }),
          );
          return;
        }

        const headers: Record<string, string> = {};
        if (typeof req.headers.authorization === "string") {
          headers.authorization = req.headers.authorization;
        }
        headers.accept =
          (req.headers.accept as string | undefined) ?? "application/json";
        if (typeof req.headers["content-type"] === "string") {
          headers["content-type"] = req.headers["content-type"];
        }

        const method = (req.method ?? "GET").toUpperCase();
        const hasBody = method !== "GET" && method !== "HEAD";

        let body: Buffer | undefined;
        if (hasBody) {
          const chunks: Buffer[] = [];
          for await (const chunk of req) {
            chunks.push(chunk as Buffer);
          }
          body = Buffer.concat(chunks);
        }

        try {
          const upstream = await fetch(target.toString(), {
            method,
            headers,
            body,
          });

          res.statusCode = upstream.status;
          upstream.headers.forEach((value, key) => {
            if (!HOP_BY_HOP.has(key.toLowerCase())) {
              res.setHeader(key, value);
            }
          });
          const buf = Buffer.from(await upstream.arrayBuffer());
          res.end(buf);
        } catch (err) {
          res.statusCode = 502;
          res.setHeader("content-type", "application/json");
          res.end(
            JSON.stringify({
              error: `Upstream fetch failed: ${err instanceof Error ? err.message : String(err)}`,
            }),
          );
        }
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), snowProxy()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
});
