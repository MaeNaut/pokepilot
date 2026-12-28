import { useSyncExternalStore } from "react";
import { findToolPage, type ToolPage } from "./toolPages";

const navigationEvent = "pokepilot:tool-navigation";

function subscribe(notify: () => void) {
  window.addEventListener("popstate", notify);
  window.addEventListener(navigationEvent, notify);
  return () => {
    window.removeEventListener("popstate", notify);
    window.removeEventListener(navigationEvent, notify);
  };
}

function currentPage() {
  return findToolPage(window.location.pathname);
}

export function useToolPage() {
  return useSyncExternalStore(subscribe, currentPage, () => undefined);
}

export function navigateToTool(page: ToolPage, replace = false) {
  if (page.path === window.location.pathname) return;
  if (replace) {
    const url = new URL(window.location.href);
    url.pathname = page.path;
    window.history.replaceState(window.history.state, "", url);
  } else {
    window.history.pushState(null, "", page.path);
  }
  // History API writes do not fire popstate. Both the mode and the language follow this URL.
  window.dispatchEvent(new Event(navigationEvent));
}
