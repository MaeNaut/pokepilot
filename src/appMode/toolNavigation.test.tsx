// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { AppModeControl } from "../components/HeaderModeControls";
import { LocalizationProvider } from "../i18n/LocalizationProvider";
import { useLocalization } from "../i18n/useLocalization";
import { APP_MODE_STORAGE_KEY } from "./appMode";
import { getToolPage, toolPages } from "./toolPages";
import { useAppMode } from "./useAppMode";

function Controls() {
  const { locale, setLocale } = useLocalization();
  const { appMode, setAppMode } = useAppMode(locale);
  return <>
    <output>{locale}:{appMode}</output>
    <button onClick={() => setLocale("en")}>English</button>
    <AppModeControl appMode={appMode} onChange={setAppMode} />
  </>;
}

let root: Root;
const toggle = () => document.querySelector<HTMLAnchorElement>("a.app-mode-toggle")!;
const state = () => document.querySelector("output")!.textContent;
const canonical = () => document.querySelector<HTMLLinkElement>('link[rel="canonical"]')!.href;
const render = (path: string) => {
  history.replaceState(null, "", path);
  act(() => root.render(<LocalizationProvider><Controls /></LocalizationProvider>));
};

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  document.head.innerHTML = '<title>Home</title><link rel="canonical" href="https://pokepilot.app/"><meta name="description" content="Home">';
  document.body.innerHTML = '<div id="root"></div>';
  root = createRoot(document.getElementById("root")!);
});
afterEach(() => {
  act(() => root.unmount());
  localStorage.clear();
  history.replaceState(null, "", "/");
  vi.unstubAllGlobals();
});

it.each(toolPages)("uses the language of $path on first visit", page => {
  render(page.path);
  expect(state()).toBe(page.locale + ":" + page.mode);
  expect(location.pathname).toBe(page.path);
  expect(localStorage.getItem("pokepilot:locale")).toBeNull();
});

it.each(toolPages)("keeps the tool in $path but uses the saved language", page => {
  const preferred = page.locale === "ko" ? "en" : "ko";
  const savedMode = page.mode === "calculator" ? "builder" : "calculator";
  localStorage.setItem("pokepilot:locale", preferred);
  localStorage.setItem(APP_MODE_STORAGE_KEY, savedMode);
  const translated = getToolPage(page.mode, preferred);
  const length = history.length;
  render(page.path + "?source=search#section");
  expect(history.length).toBe(length);
  expect(location.pathname + location.search + location.hash).toBe(translated.path + "?source=search#section");
  expect(state()).toBe(preferred + ":" + page.mode);
  expect(document.documentElement.lang).toBe(preferred);
  expect(document.title).toBe(translated.heading + " | PokePilot");
  expect(canonical()).toBe("https://pokepilot.app" + translated.path);
  expect(toggle().pathname).toBe(getToolPage(savedMode, preferred).path);
  expect(localStorage.getItem("pokepilot:locale")).toBe(preferred);
  expect(localStorage.getItem(APP_MODE_STORAGE_KEY)).toBe(savedMode);
});

it("keeps mode, language and search metadata together through navigation and Back", () => {
  localStorage.setItem("pokepilot:locale", "ko");
  render("/");
  expect(state()).toBe("ko:builder");
  act(() => toggle().click());
  expect(location.pathname).toBe("/ko/damage-calculator.html");
  expect(localStorage.getItem(APP_MODE_STORAGE_KEY)).toBe("calculator");
  expect(state()).toBe("ko:calculator");
  const length = history.length;
  act(() => document.querySelector("button")!.click());
  expect(localStorage.getItem("pokepilot:locale")).toBe("en");
  expect(history.length).toBe(length);
  expect(state()).toBe("en:calculator");
  expect(document.querySelectorAll("link[hreflang]")).toHaveLength(3);
  expect(canonical()).toBe("https://pokepilot.app/en/damage-calculator.html");
  expect(document.querySelector<HTMLMetaElement>('meta[name="description"]')!.content)
    .toBe(getToolPage("calculator", "en").description);
  act(() => {
    history.replaceState(null, "", "/");
    window.dispatchEvent(new PopStateEvent("popstate"));
  });
  expect(state()).toBe("en:builder");
  expect(document.title).toBe("Home");
  expect(canonical()).toBe("https://pokepilot.app/");
  expect(document.querySelectorAll("link[hreflang]")).toHaveLength(0);
  expect(document.querySelector<HTMLMetaElement>('meta[name="description"]')!.content).toBe("Home");
});

it("leaves modified link clicks to the browser", () => {
  render("/ko/team-builder.html");
  const event = new MouseEvent("click", { bubbles: true, cancelable: true, ctrlKey: true });
  let intercepted = false;
  document.addEventListener("click", click => {
    intercepted = click.defaultPrevented;
    click.preventDefault();
  }, { once: true });
  act(() => { toggle().dispatchEvent(event); });
  expect(intercepted).toBe(false);
  expect(location.pathname).toBe("/ko/team-builder.html");
  expect(localStorage.getItem(APP_MODE_STORAGE_KEY)).toBeNull();
});
