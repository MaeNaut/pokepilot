// @vitest-environment jsdom
import { act, type ComponentProps } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it, vi } from "vitest";
import { HeaderAccountMenu } from "./HeaderAccountMenu";
import { LocalizationProvider } from "../i18n/LocalizationProvider";
import { registerAccountCollectionSync, reportAccountCollectionSync } from "../utils/accountCollectionSyncStatus";

type Account = ComponentProps<typeof HeaderAccountMenu>["account"];

describe("account settings", () => {
  it.each([false, true])("opens setting choices only on request (mobile=%s)", async (mobile) => {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
    vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: mobile, addEventListener() {}, removeEventListener() {} })));
    vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    localStorage.setItem("pokepilot:locale", "en");
    const container = document.createElement("div"); container.id = "root"; document.body.append(container);
    const root = createRoot(container);
    const onLocaleChange = vi.fn(); const onThemePreferenceChange = vi.fn();
    try {
      await act(async () => root.render(<LocalizationProvider><HeaderAccountMenu
        account={{ enabled: false, status: "guest" } as Account} locale="en" onLocaleChange={onLocaleChange}
        themePreference="system" onThemePreferenceChange={onThemePreferenceChange} /></LocalizationProvider>));
      await act(async () => container.querySelector<HTMLButtonElement>("button.header-account-trigger")!.click());
      expect(document.querySelector('[role="menu"]')).toBeNull();
      expect(container.querySelectorAll('.header-account-setting-trigger [data-icon="chevron-left"]'))
        .toHaveLength(mobile ? 0 : 2);
      const trigger = container.querySelector<HTMLButtonElement>('.header-account-setting-trigger[aria-label="Theme"]')!;
      await act(async () => trigger.click());
      const menu = document.querySelector('[role="menu"]')!;
      expect(menu.querySelectorAll('[role="menuitemradio"]')).toHaveLength(3);
      expect(Boolean(menu.closest('[aria-modal="true"]'))).toBe(mobile);
      expect(Boolean(container.inert)).toBe(mobile);
      await act(async () => { menu.querySelectorAll<HTMLButtonElement>("button")[2].click(); });
      expect(onThemePreferenceChange).toHaveBeenCalledWith("dark");
      expect(document.querySelector('[role="menu"]')).toBeNull();
      expect(Boolean(container.inert)).toBe(false);
      expect(document.activeElement).toBe(trigger);
      const language = container.querySelector<HTMLButtonElement>('.header-account-setting-trigger[aria-label="Language"]')!;
      await act(async () => language.click());
      await act(async () => document.querySelector<HTMLButtonElement>('[role="menuitemradio"][lang="ko"]')!.click());
      expect(onLocaleChange).toHaveBeenCalledWith("ko");
      await act(async () => trigger.click());
      await act(async () => document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
      expect(document.querySelector('[role="menu"]')).toBeNull();
      expect(container.querySelector(".header-account-popover")).not.toBeNull();
      await act(async () => document.body.dispatchEvent(new Event("pointerdown", { bubbles: true })));
      expect(container.querySelector(".header-account-popover")).toBeNull();
    } finally {
      await act(async () => root.unmount()); container.remove(); localStorage.clear();
      vi.unstubAllGlobals(); vi.restoreAllMocks();
    }
  });

  it("warns about unsynced changes and requires confirmation before signing out", async () => {
    Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
    localStorage.setItem("pokepilot:locale", "en");
    const token = Symbol("test-sync");
    const retry = vi.fn().mockResolvedValue(true);
    const unregister = registerAccountCollectionSync(token, retry);
    reportAccountCollectionSync(token, true, true);
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);
    const account = {
      enabled: true, status: "ready", user: { id: "a", name: "Tester" },
      busy: false,
      act: vi.fn(),
    } as unknown as Account;
    try {
      await act(async () => root.render(
        <LocalizationProvider>
          <HeaderAccountMenu account={account} locale="en" onLocaleChange={vi.fn()}
            themePreference="system" onThemePreferenceChange={vi.fn()} />
        </LocalizationProvider>,
      ));
      await act(async () => container.querySelector<HTMLButtonElement>('button.header-account-trigger')!.click());
      expect(container.textContent).toContain("Some account data could not sync");
      expect(container.querySelector("button.header-account-trigger.has-sync-issue")).not.toBeNull();
      const button = (label: string) => [...container.querySelectorAll<HTMLButtonElement>("button")]
        .find((element) => element.textContent?.includes(label))!;
      expect(container.querySelector('input[type="password"]')).toBeNull();
      await act(async () => button("Retry sync").click());
      expect(retry).toHaveBeenCalledOnce();
      await act(async () => button("Sign out").click());
      expect(account.act).not.toHaveBeenCalled();
      await act(async () => reportAccountCollectionSync(token, false, false));
      localStorage.setItem("pokepilot.savedTeams.pending.v1:other-tab",
        JSON.stringify({ accountId: "a", baseline: [], items: [] }));
      confirm.mockClear();
      await act(async () => button("Sign out").click());
      expect(confirm).toHaveBeenCalledOnce();
      expect(account.act).not.toHaveBeenCalled();
      confirm.mockReturnValue(true);
      await act(async () => button("Sign out").click());
      expect(account.act).toHaveBeenCalledWith("logout");
      confirm.mockReturnValue(false);
      await act(async () => button("Delete account").click());
      confirm.mockReturnValue(true);
      await act(async () => button("Delete account").click());
      expect(account.act).toHaveBeenCalledWith("delete");
    } finally {
      await act(async () => root.unmount());
      container.remove();
      unregister();
      confirm.mockRestore();
      localStorage.clear();
    }
  });
});
