// @vitest-environment jsdom
import { act, type ComponentProps } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { readAccountCopilotHistory, writeAccountCopilotHistory } from "../api/accountStorage";
import { readAnalysisQuota } from "../api/analysisQuota";
import { deferred } from "../test/renderHook";
import type { ChatGPTConnection } from "../utils/copilotAnalysisRoute";
import { getStoredCopilotHistory } from "../utils/copilotHistory";
import { CopilotPanel } from "./CopilotPanel";

const request = { scope: "pokemon", locale: "en", teamName: "Test", battleFormat: "singles", sets: [] };
const analysis = { version: 2, scope: "pokemon", title: "Plan result", paragraphs: ["A finding."], recommendations: [] };
const grant = (signal = new AbortController().signal) => ({
  accountId: "a", status: "ready", signal,
  models: [
    { id: "example-a", label: "Example A", efforts: ["low"] },
    { id: "example-b", label: "Example B", efforts: ["medium", "high"] },
  ],
  analyze: vi.fn(async () => ({
    ok: true as const, analysis,
    execution: { durationMs: 30, totalTokens: 77, estimatedCostUsd: 99, privateField: true },
  })),
} satisfies ChatGPTConnection);

vi.mock("../api/accountStorage", () => ({
  readAccountCopilotHistory: vi.fn(), writeAccountCopilotHistory: vi.fn(),
}));
vi.mock("../api/analysisQuota", () => ({ readAnalysisQuota: vi.fn() }));
vi.mock("../i18n/useLocalization", () => ({ useLocalization: () => ({ locale: "en", t: (key: string) => key }) }));
vi.mock("../hooks/useCopilotRequestPreparation", () => ({ useCopilotRequestPreparation: () => ({
  request, prepareRequest: async () => request, isAnalysisPreparing: false,
  recommendationState: {}, optimizationState: {}, matchupState: {},
}) }));
vi.mock("./CopilotAnalysisResult", () => ({
  CopilotAnalysisResult: ({ response }: { response: { title: string } }) => <p>{response.title}</p>,
}));

const cleanups: (() => Promise<void>)[] = [];
beforeEach(() => {
  localStorage.clear();
  vi.resetAllMocks();
  vi.stubGlobal("fetch", vi.fn());
  vi.mocked(readAccountCopilotHistory).mockResolvedValue({ value: [], version: '"v1"' });
  vi.mocked(writeAccountCopilotHistory).mockResolvedValue('"v2"');
  vi.mocked(readAnalysisQuota).mockResolvedValue({ remaining: 0, limit: 5, resetsAt: 0 });
});
afterEach(async () => {
  for (const cleanup of cleanups.splice(0)) await cleanup();
  const network = fetch;
  vi.unstubAllGlobals();
  expect(network).not.toHaveBeenCalled();
});

async function mount(chatGPT?: ChatGPTConnection) {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const save = vi.fn<ComponentProps<typeof CopilotPanel>["onSaveTeamForAnalysis"]>()
    .mockResolvedValue({ teamId: "saved", isCurrent: () => true });
  const props = {
    chatGPT, analysisPreference: { scope: "pokemon" }, setAnalysisPreference: vi.fn(),
    account: { enabled: true, status: "ready", user: { id: "a" }, ensureAuthenticated: async () => true },
    savedTeamId: "saved", onSaveTeamForAnalysis: save, battleFormat: "singles", team: [{ id: "garchomp" }],
    selectedSlot: 0, abilityIndexStatus: "ready", showdownLegalityStatus: "ready",
  } as unknown as ComponentProps<typeof CopilotPanel>;
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  const render = () => act(async () => { root.render(<CopilotPanel {...props} />); });
  cleanups.push(async () => { await act(async () => root.unmount()); container.remove(); });
  await render();
  const button = (selector: string) => container.querySelector<HTMLButtonElement>(selector)!;
  const click = (selector: string) => act(async () => { button(selector).click(); });
  return { props, render, container, button, click, save };
}

const toggle = ".copilot-footer .copilot-plan-toggle";
const picker = ".copilot-footer .copilot-reasoning-trigger";
const modelB = ".copilot-reasoning-menu button.copilot-model-option:last-child";
const effort = ".copilot-efforts button";
const open = ".copilot-analyze-button";
const confirm = ".copilot-analyze-confirmation-actions button:last-child";

it("keeps free analysis as the only choice without a usable same-account grant", async () => {
  const app = await mount();
  expect(app.button(toggle)).toBeNull();
  for (const connection of [
    { accountId: "a", status: "identity-only" } as const,
    { ...grant(), accountId: "b" }, { ...grant(), models: [] },
  ]) {
    app.props.chatGPT = connection;
    await app.render();
    expect(app.button(toggle)).toBeNull();
    expect(app.button(picker)).toBeNull();
  }
  await app.click(open);
  expect(app.container.textContent).toContain("Luna low");
  expect(app.button(confirm).disabled).toBe(true);
});

it("confirms the selected pair, stores plan provenance, and reopens without changing billing", async () => {
  const connection = grant();
  const app = await mount(connection);
  expect(app.button(toggle).getAttribute("aria-pressed")).toBe("false");
  await app.click(toggle);
  await app.click(picker);
  expect(app.container.querySelectorAll(effort)).toHaveLength(1);
  await app.click(modelB);
  expect(app.container.querySelectorAll(effort)).toHaveLength(2);
  expect(app.button(effort).textContent).toBe("medium");
  expect(app.button(effort).getAttribute("aria-pressed")).toBe("true");
  await app.click(effort + ":last-child");
  expect(app.button(picker).textContent).toBe("Example B high");
  expect(app.button(picker).getAttribute("aria-expanded")).toBe("false");
  expect(document.activeElement).toBe(app.button(picker));
  await app.click(open);
  const confirmation = app.container.querySelector('[role="dialog"]')!;
  expect(confirmation.textContent).toContain("ChatGPT · Example B · high");
  expect(confirmation.textContent).toContain("copilot.planNotice");
  expect(confirmation.textContent).not.toMatch(/Luna|freeQuota|ownerBudget|estimateTime/);
  expect(readAnalysisQuota).not.toHaveBeenCalled();
  expect(connection.analyze).not.toHaveBeenCalled();
  await app.click(confirm);
  expect(connection.analyze).toHaveBeenCalledExactlyOnceWith(request, {
    funding: "chatgpt", modelId: "example-b", reasoningEffort: "high",
  });
  expect(app.container.textContent).toContain("Plan result");
  const stored = getStoredCopilotHistory();
  expect(stored).toHaveLength(1);
  expect(stored[0]).toMatchObject({
    response: { source: "chatgpt" }, modelId: "example-b", reasoningEffort: "high",
    execution: { durationMs: 30, totalTokens: 77 },
  });
  expect(JSON.stringify(stored)).not.toMatch(/privateField|estimatedCostUsd|signal|accountId/);
  await app.click(toggle);
  expect(app.container.querySelector(".copilot-footer")?.textContent).toContain("GPT 6 Luna low");
  expect(app.container.textContent).not.toContain("Plan result");
  await app.click(".copilot-history-button");
  expect(document.querySelector(".copilot-history-meta")?.textContent).toContain("ChatGPT · Example B · high");
  await act(async () => { document.querySelector<HTMLButtonElement>(".copilot-history-list button")!.click(); });
  expect(app.container.textContent).toContain("Plan result");
  expect(app.button(toggle).getAttribute("aria-pressed")).toBe("false");
  await app.click(open);
  expect(app.button(confirm).disabled).toBe(true);
  expect(connection.analyze).toHaveBeenCalledOnce();
});

it("previews locked models without opting in, restores focus on Escape, and dismisses outside", async () => {
  const connection = grant();
  const app = await mount(connection);
  await app.click(picker);
  expect(app.button(modelB).disabled).toBe(true);
  await app.click(modelB);
  expect(app.button(toggle).getAttribute("aria-pressed")).toBe("false");
  expect(app.button(picker).textContent).toBe("GPT 6 Luna low");
  await act(async () => {
    app.button(picker).dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  });
  expect(app.button(picker).getAttribute("aria-expanded")).toBe("false");
  expect(document.activeElement).toBe(app.button(picker));
  await app.click(toggle);
  await app.click(picker);
  await act(async () => { document.body.dispatchEvent(new Event("pointerdown", { bubbles: true })); });
  expect(app.button(picker).getAttribute("aria-expanded")).toBe("false");
  expect(connection.analyze).not.toHaveBeenCalled();
  expect(readAnalysisQuota).not.toHaveBeenCalled();
});

it("restores the last plan pair only on an explicit toggle within the same grant", async () => {
  const app = await mount(grant());
  await app.click(toggle);
  await app.click(picker);
  await app.click(modelB);
  await app.click(effort + ":last-child");
  await app.click(toggle);
  expect(app.button(picker).textContent).toBe("GPT 6 Luna low");
  await app.click(toggle);
  expect(app.button(picker).textContent).toBe("Example B high");
  await app.click(toggle);
  app.props.chatGPT = grant();
  await app.render();
  expect(app.button(toggle).getAttribute("aria-pressed")).toBe("false");
  await app.click(toggle);
  expect(app.button(picker).textContent).toBe("Example A low");
  expect(readAnalysisQuota).not.toHaveBeenCalled();
});

it("shows the plan limit without consuming a free analysis or retrying", async () => {
  const analyze = vi.fn(async () => ({ ok: false as const, reason: "limited" as const }));
  const controller = new AbortController();
  const app = await mount({ ...grant(controller.signal), analyze });
  await app.click(toggle);
  await app.click(open);
  await app.click(confirm);
  expect(analyze).toHaveBeenCalledOnce();
  expect(app.container.textContent).toContain("ChatGPT usage limit");
  expect(app.container.querySelector(".is-error a")?.getAttribute("href")).toBe("https://chatgpt.com/settings/usage");
  expect(app.container.querySelector(".is-error button")).toBeNull();
  expect(readAnalysisQuota).not.toHaveBeenCalled();
  expect(writeAccountCopilotHistory).not.toHaveBeenCalled();
  await act(async () => { controller.abort(); });
  expect(app.container.textContent).toContain("copilot.planChanged");
  expect(app.container.textContent).not.toContain("ChatGPT usage limit");
  expect(app.button(open).disabled).toBe(true);
  expect(app.button(picker).disabled).toBe(true);
  expect(app.button(toggle).getAttribute("aria-pressed")).toBe("true");
});

it("closes the picker if the chosen pair disappears and requires explicit recovery", async () => {
  const connection = grant();
  const app = await mount(connection);
  await app.click(toggle);
  await app.click(picker);
  expect(app.button(modelB)).not.toBeNull();
  app.props.chatGPT = { ...connection, models: [connection.models[1]] };
  await app.render();
  expect(app.button(modelB)).toBeNull();
  expect(app.button(open).disabled).toBe(true);
  expect(app.button(picker).textContent).toBe("copilot.reselectPlan");
  await app.click(picker);
  expect(app.button(picker).textContent).toBe("Example B medium");
  expect(app.button(open).disabled).toBe(false);
  expect(connection.analyze).not.toHaveBeenCalled();
  expect(readAnalysisQuota).not.toHaveBeenCalled();
});

it("invalidates confirmation on grant replacement and blocks further dispatch until reselected", async () => {
  const first = grant(), next = grant();
  const app = await mount(first);
  await app.click(toggle);
  await app.click(open);
  expect(app.button(confirm)).not.toBeNull();
  app.props.chatGPT = next;
  await app.render();
  expect(app.button(confirm)).toBeNull();
  expect(app.button(open).disabled).toBe(true);
  expect(app.container.textContent).toContain("copilot.planChanged");
  await app.click(picker);
  expect(app.button(open).disabled).toBe(false);
  expect(first.analyze).not.toHaveBeenCalled();
  expect(next.analyze).not.toHaveBeenCalled();
});

it("discards the previous account's selection and pending confirmation on account changes", async () => {
  const connection = grant();
  const app = await mount(connection);
  await app.click(toggle);
  await app.click(open);
  expect(app.button(confirm)).not.toBeNull();
  const initial = app.props.account;
  app.props.account = { ...initial, user: { ...initial.user!, id: "b" } };
  await app.render();
  expect(app.button(confirm)).toBeNull();
  expect(app.button(toggle)).toBeNull();
  app.props.account = initial;
  await app.render();
  expect(app.button(toggle).getAttribute("aria-pressed")).toBe("false");
  expect(connection.analyze).not.toHaveBeenCalled();
  expect(readAnalysisQuota).not.toHaveBeenCalled();
});

it("stops a pending submission on revocation while saving without switching to free", async () => {
  const controller = new AbortController();
  const connection = grant(controller.signal);
  const app = await mount(connection);
  const pending = deferred<{ teamId: string; isCurrent: () => boolean }>();
  app.save.mockReturnValueOnce(pending.promise);
  await app.click(toggle);
  await app.click(open);
  await app.click(confirm);
  expect(app.save).toHaveBeenCalledOnce();
  expect(app.button(toggle).disabled).toBe(true);
  expect(app.button(picker).disabled).toBe(true);
  await act(async () => {
    controller.abort();
    pending.resolve({ teamId: "saved", isCurrent: () => true });
  });
  expect(connection.analyze).not.toHaveBeenCalled();
  expect(readAnalysisQuota).not.toHaveBeenCalled();
  expect(app.button(open).disabled).toBe(true);
  await app.click(toggle);
  await app.click(open);
  expect(readAnalysisQuota).toHaveBeenCalledOnce();
  expect(app.button(confirm).disabled).toBe(true);
});
