// @vitest-environment jsdom
import { act, useCallback, useState, type ComponentProps, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { CopilotAnalyzeControl } from "./CopilotAnalyzeControl";
import { readAnalysisQuota } from "../api/analysisQuota";
import type { CopilotAnalysisRequest } from "../utils/copilotContracts";
import { deferred } from "../test/renderHook";

vi.mock("../api/analysisQuota", () => ({ readAnalysisQuota: vi.fn() }));
const request = { scope: "team", sets: Array(6).fill({}), battleFormat: "singles" } as CopilotAnalysisRequest;
beforeEach(() => { vi.mocked(readAnalysisQuota).mockReset(); });

vi.mock("../i18n/useLocalization", () => ({
  useLocalization: () => ({
    locale: "en",
    t: (key: string, values?: Record<string, unknown>) => values ? key + JSON.stringify(values) : key,
  }),
}));
const cleanups: Array<() => Promise<void>> = [];
afterEach(async () => { for (const cleanup of cleanups.splice(0)) await cleanup(); });
async function mount(node: ReactNode) {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const container = document.createElement("div");
  document.body.append(container);
  const root = createRoot(container);
  const render = async (next: ReactNode) => { await act(async () => { root.render(next); }); };
  await render(node);
  cleanups.push(async () => { await act(async () => root.unmount()); container.remove(); });
  return { container, render };
}
async function click(element: Element | null) {
  expect(element).not.toBeNull();
  await act(async () => { (element as HTMLElement).click(); });
}
type AnalyzeProps = ComponentProps<typeof CopilotAnalyzeControl>;
function AnalyzeHarness(props: Partial<AnalyzeProps>) {
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);
  return <CopilotAnalyzeControl scope="team" request={request}
    isAnalyzeDisabled={false} isBusy={false} hasResponse={false}
    analyzeLabel="Analyze" onConfirm={() => {}}
    {...props} isAnalyzeConfirmationOpen={open}
    onRequest={() => setOpen(true)} onClose={close} />;
}

it("asks for confirmation before analysis and displays the matching estimates", async () => {
  const onConfirm = vi.fn();
  const { container } = await mount(<AnalyzeHarness onConfirm={onConfirm} />);
  await click(container.querySelector(".copilot-analyze-button"));
  expect(onConfirm).not.toHaveBeenCalled();
  const dialog = container.querySelector('[role="dialog"]')!;
  expect(dialog.textContent).toContain('10–28');
  expect(dialog.querySelector(".copilot-analyze-confirmation-model")?.textContent).toBe("GPT 6 Luna");
  expect(dialog.textContent).not.toContain("$");
  expect(dialog.textContent).toContain("copilot.autoSaveNotice");
  expect(document.activeElement).toBe(dialog.querySelector("strong"));
  await click(dialog.querySelectorAll("button")[1]);
  expect(onConfirm).toHaveBeenCalledTimes(1);
});

it("does not submit while checking quota, aborts on dismiss, and ignores late responses", async () => {
  const pending = deferred<Awaited<ReturnType<typeof readAnalysisQuota>>>();
  vi.mocked(readAnalysisQuota).mockReturnValueOnce(pending.promise);
  const onConfirm = vi.fn();
  const { container } = await mount(<AnalyzeHarness accountId="account" onConfirm={onConfirm} />);
  await click(container.querySelector(".copilot-analyze-button"));
  expect(container.textContent).toContain("copilot.quotaLoading");
  const confirm = container.querySelector<HTMLButtonElement>(".copilot-analyze-confirmation-actions button:last-child")!;
  expect(confirm.disabled).toBe(true);
  await click(confirm);
  expect(onConfirm).not.toHaveBeenCalled();
  const signal = vi.mocked(readAnalysisQuota).mock.calls[0][1];
  await click(container.querySelector(".copilot-analyze-confirmation-actions button"));
  expect(signal.aborted).toBe(true);
  await act(async () => pending.resolve({ limit: 5, remaining: 5, resetsAt: 1000 }));
  expect(container.querySelector('[role="dialog"]')).toBeNull();
});

it("allows explicit confirmation without a fabricated duration if the estimate fails", async () => {
  const onConfirm = vi.fn();
  const { container } = await mount(<AnalyzeHarness request={{ ...request, sets: [] }} onConfirm={onConfirm} />);
  await click(container.querySelector(".copilot-analyze-button"));
  expect(container.textContent).toContain("copilot.estimateUnavailable");
  await click(container.querySelector(".copilot-analyze-confirmation-actions button:last-child"));
  expect(onConfirm).toHaveBeenCalledOnce();
});

it("shows elapsed time only during analysis and resets it for the next request", async () => {
  vi.useFakeTimers();
  try {
    const start = new Date("2026-10-14T12:00:00Z").getTime();
    vi.setSystemTime(start);
    const { container, render } = await mount(<AnalyzeHarness isBusy isAnalyzeDisabled startedAt={start} />);
    expect(container.querySelector(".copilot-analyze-timer")?.textContent).toBe("0:00");
    await act(async () => { vi.advanceTimersByTime(65000); });
    expect(container.querySelector(".copilot-analyze-timer")?.textContent).toBe("1:05");
    expect(container.querySelector("button")?.getAttribute("aria-label")).toBe("copilot.analyzing");
    await render(<AnalyzeHarness />);
    expect(container.querySelector(".copilot-analyze-timer")).toBeNull();
    expect(vi.getTimerCount()).toBe(0);
    await render(<AnalyzeHarness isBusy isAnalyzeDisabled startedAt={Date.now()} />);
    expect(container.querySelector(".copilot-analyze-timer")?.textContent).toBe("0:00");
  } finally { vi.useRealTimers(); }
});

it.each(["cancel", "Escape"])("returns focus to the analysis button on %s", async (action) => {
  const { container } = await mount(<AnalyzeHarness />);
  const trigger = container.querySelector(".copilot-analyze-button")!;
  await click(trigger);
  const dialog = container.querySelector('[role="dialog"]')!;
  if (action === "cancel") await click(dialog.querySelector("button"));
  else await act(async () => {
    dialog.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  });
  expect(container.querySelector('[role="dialog"]')).toBeNull();
  expect(document.activeElement).toBe(trigger);
});

it.each([
  { scope: "pokemon" }, { isAnalyzeDisabled: true },
] as Partial<AnalyzeProps>[])("closes confirmation when the analysis context changes: %j", async (props) => {
  const { container, render } = await mount(<AnalyzeHarness />);
  await click(container.querySelector(".copilot-analyze-button"));
  await render(<AnalyzeHarness {...props} />);
  expect(container.querySelector('[role="dialog"]')).toBeNull();
});

it("closes on an account switch and ignores the previous account's pending allowance", async () => {
  const pending = deferred<Awaited<ReturnType<typeof readAnalysisQuota>>>();
  const available = { limit: 5, remaining: 4, resetsAt: Date.now() + 3600000 };
  vi.mocked(readAnalysisQuota).mockReturnValueOnce(pending.promise).mockResolvedValue(available);
  const { container, render } = await mount(<AnalyzeHarness accountId="first" />);
  await click(container.querySelector(".copilot-analyze-button"));
  const firstSignal = vi.mocked(readAnalysisQuota).mock.calls[0][1];
  await render(<AnalyzeHarness accountId="second" />);
  expect(firstSignal.aborted).toBe(true);
  expect(container.querySelector('[role="dialog"]')).toBeNull();
  await click(container.querySelector(".copilot-analyze-button"));
  await act(async () => { pending.resolve({ ...available, remaining: 0 }); });
  expect(readAnalysisQuota).toHaveBeenLastCalledWith("second", expect.any(AbortSignal));
  expect(container.textContent).toContain('copilot.freeQuota{"remaining":4,"limit":5}');
});

it("blocks exhausted accounts and checks the server again on focus", async () => {
  const quota = { limit: 5, remaining: 0, resetsAt: Date.now() + 3600000 };
  vi.mocked(readAnalysisQuota).mockResolvedValueOnce(quota).mockResolvedValueOnce({ ...quota, remaining: 2 });
  const onConfirm = vi.fn();
  const { container } = await mount(<AnalyzeHarness accountId="account" onConfirm={onConfirm} />);
  await click(container.querySelector(".copilot-analyze-button"));
  expect(readAnalysisQuota).toHaveBeenCalledWith("account", expect.any(AbortSignal));
  const button = container.querySelector<HTMLButtonElement>(".copilot-analyze-confirmation-actions button:last-child")!;
  expect(button.disabled).toBe(true);
  await click(button);
  expect(onConfirm).not.toHaveBeenCalled();
  await act(async () => { window.dispatchEvent(new Event("focus")); });
  expect(container.textContent).toContain('copilot.freeQuota{"remaining":2,"limit":5}');
  expect(button.disabled).toBe(false);
});

it("shows only the owner's spend, blocks exhaustion, and clears the details on account change", async () => {
  const usage = {
    owner: true as const, calls: 7, usedMicroUsd: 12_345, reservedMicroUsd: 3_000,
    limitMicroUsd: 1_000_000, resetsAt: Date.now() + 3600000,
  };
  vi.mocked(readAnalysisQuota).mockResolvedValueOnce(usage)
    .mockResolvedValueOnce({ ...usage, usedMicroUsd: 1_000_000 })
    .mockResolvedValue({ limit: 5, remaining: 3, resetsAt: usage.resetsAt });
  const { container, render } = await mount(<AnalyzeHarness accountId="owner" />);
  await click(container.querySelector(".copilot-analyze-button"));
  const button = container.querySelector<HTMLButtonElement>(".copilot-analyze-confirmation-actions button:last-child")!;
  expect(container.textContent).toContain('copilot.ownerUsage{"count":7}');
  expect(container.textContent).toContain("$0.012345 / $1.00");
  expect(container.textContent).toContain("$0.003");
  expect(container.textContent).not.toContain("copilot.freeQuota");
  expect(button.disabled).toBe(false);
  await act(async () => { window.dispatchEvent(new Event("focus")); });
  expect(container.textContent).toContain("copilot.ownerExhausted");
  expect(button.disabled).toBe(true);
  await render(<AnalyzeHarness accountId="member" />);
  expect(container.querySelector('[role="dialog"]')).toBeNull();
  await click(container.querySelector(".copilot-analyze-button"));
  expect(container.textContent).toContain("copilot.freeQuota");
  expect(container.textContent).not.toContain("copilot.owner");
  expect(container.textContent).not.toContain("$1.00");
});

it("never invents a remaining quota if the server cannot be reached", async () => {
  vi.mocked(readAnalysisQuota).mockRejectedValueOnce(new Error("offline"));
  const { container } = await mount(<AnalyzeHarness accountId="account" />);
  await click(container.querySelector(".copilot-analyze-button"));
  expect(container.textContent).toContain("copilot.quotaUnavailable");
  expect(container.textContent).not.toContain("copilot.freeQuota");
});
