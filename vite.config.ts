import { defineConfig } from "vite";
import { championsRevision } from "./scripts/lib/championsRevision";
import react from "@vitejs/plugin-react";
import { findToolPage, toolMetadata, toolPages } from "./src/appMode/toolPages";
import { resolveOpenAiApiKey } from "./server/openAiEnvironment";
import { resolvePokePilotSafeguardMode } from "./server/pokepilotOperations";
import { createPokePilotOperationsRuntime } from "./server/pokepilotOperationsRuntime";
import { vitePokePilotApiPlugin } from "./server/vitePokePilotApiPlugin";
import { viteBattleUsagePlugin } from "./server/viteBattleUsagePlugin";

export default defineConfig(({ mode }) => {
  const projectRoot = process.cwd();
  const openAiApiKey = resolveOpenAiApiKey(projectRoot, mode);
  const safeguardMode = resolvePokePilotSafeguardMode(mode);
  const operationsRuntime = createPokePilotOperationsRuntime();

  return {
    define: { __CHAMPIONS_REVISION__: JSON.stringify(mode === "test" ? "" : championsRevision()) },
    build: {
      rollupOptions: {
        input: ["index.html", ...toolPages.map(page => page.path.slice(1))],
      },
    },
    plugins: [
      react(),
      {
        name: "pokepilot-tool-metadata",
        transformIndexHtml(_html, { path }) {
          const page = findToolPage(path);
          if (!page) return;
          const { title, tags } = toolMetadata(page);
          return [{ tag: "title", children: title }, ...tags].map(tag => ({
            ...tag, injectTo: "head" as const,
          }));
        },
      },
      viteBattleUsagePlugin(),
      vitePokePilotApiPlugin(
        openAiApiKey,
        safeguardMode,
        operationsRuntime.operations,
        operationsRuntime.kind,
      ),
    ],
  };
});
