import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { createServer, normalizePath } from "vite";

// An independent dev server: no site API plugin, provider keys, .env, or account backend.
const preview = normalizePath(fileURLToPath(new URL("../src/preview/", import.meta.url)));
const server = await createServer({
  configFile: false,
  envFile: false,
  envDir: false,
  envPrefix: "POKEPILOT_PREVIEW_PUBLIC_",
  mode: "chatgpt-preview",
  define: { "import.meta.env.VITE_ACCOUNT_AUTH_ENABLED": JSON.stringify("true") },
  server: { host: "127.0.0.1", port: 5197, strictPort: true, cors: false },
  plugins: [
    react(),
    {
      name: "pokepilot-local-chatgpt",
      enforce: "pre",
      transformIndexHtml: {
        order: "pre",
        handler: html => html.replace("/src/main.tsx", "/src/preview/start.ts"),
      },
      resolveId(id, importer) {
        if (id === "./components/CopilotPanel" && importer?.endsWith("/src/App.tsx")) {
          return preview + "ChatGPTPreview.tsx";
        }
        if (id === "../hooks/useCopilotRequestPreparation" && importer?.endsWith("/components/CopilotPanel.tsx")) {
          return preview + "usePreviewRequest.ts";
        }
      },
      configureServer(vite) {
        vite.middlewares.use("/api/auth/google", (_request, response) => {
          response.writeHead(302, { Location: "/" });
          response.end();
        });
        vite.middlewares.use("/api", (_request, response) => {
          // Fail closed even if a new API path is missed by the tab-local fixtures.
          response.writeHead(404, { "Content-Type": "application/json" });
          response.end('{"error":"Local preview only"}');
        });
      },
    },
  ],
});

await server.listen();
server.printUrls();
