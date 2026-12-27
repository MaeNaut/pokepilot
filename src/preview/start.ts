import { storeWorkspaceTutorialCompleted } from "../utils/tutorialStorage";
import { selectTeamPreset } from "../utils/teamPresetVisit";
import { setUsageMetricsEnabled } from "../utils/usageMetrics";
import { previewAccountId, replay } from "./examples";

if (!import.meta.env.DEV || import.meta.env.MODE !== "chatgpt-preview" || location.hostname !== "127.0.0.1") {
  throw new Error("Local preview server required.");
}

// Only the dedicated preview entry installs this fixture. No account requests leave the tab.
const requestAsset = window.fetch.bind(window);
const user = { id: previewAccountId, name: "PokePilot Demo", email: "demo@example.invalid" };
let remaining = 5;
const resetsAt = Date.now() + 86_400_000;
window.fetch = async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : String(input), location.href);
  if (url.origin !== location.origin || !url.pathname.startsWith("/api/")) return requestAsset(input, init);
  const request = new Request(input, init);
  const key = url.pathname.slice("/api/pokepilot/".length);
  const storageKey = "preview:" + key;
  if (key === "account") {
    if (request.method === "DELETE") {
      for (const item of ["preferences", "team-library", "analysis-history"]) sessionStorage.removeItem("preview:" + item);
      return Response.json({ ok: true });
    }
    return Response.json({ enabled: true, user });
  }
  if (url.pathname === "/api/auth/logout") return Response.json({ ok: true });
  if (key === "analysis-quota") return Response.json({ remaining, limit: 5, resetsAt });
  if (key === "analyze") {
    if (!remaining) return Response.json({ ok: false, error: { code: "RATE_LIMITED" } }, { status: 429 });
    const result = await replay(await request.json());
    remaining--;
    return Response.json({ ok: true, analysis: result.analysis, metadata: { execution: result.execution } });
  }
  if (key === "preferences" || key === "analysis-history") {
    if (request.method === "PUT") sessionStorage.setItem(storageKey, await request.text());
    return new Response(sessionStorage.getItem(storageKey) ?? "{}", {
      headers: { "Content-Type": "application/json", "X-PokePilot-Storage-Version": '"local"' },
    });
  }
  if (key === "team-library") {
    const teams: { id: string }[] = JSON.parse(sessionStorage.getItem(storageKey) ?? "[]");
    if (request.method === "GET") return Response.json({ teams });
    const { operation, id, team, ids } = await request.json();
    const saved = { ...team, revision: crypto.randomUUID() };
    const other = teams.filter(entry => entry.id !== id);
    const next = operation === "save" ? [saved, ...other] : operation === "delete" ? other
      : teams.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
    sessionStorage.setItem(storageKey, JSON.stringify(next));
    return Response.json({ team: saved });
  }
  return Response.json({}, { status: 404 });
};

document.title = "PokePilot · ChatGPT Preview";
if (!localStorage.getItem("pokepilot:locale")) localStorage.setItem("pokepilot:locale", "ko");
storeWorkspaceTutorialCompleted();
setUsageMetricsEnabled(false);
selectTeamPreset("kabamanda");
void import("../main");
