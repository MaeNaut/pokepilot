import { useCallback, useEffect, useState } from "react";
import type { Locale } from "../i18n/gameTranslations";
import { getToolPage, toolMetadata } from "./toolPages";
import { navigateToTool, useToolPage } from "./useToolPage";
import {
  APP_MODE_STORAGE_KEY,
  resolveAppMode,
  type AppMode,
} from "./appMode";

function getInitialAppMode() {
  try {
    return resolveAppMode(localStorage.getItem(APP_MODE_STORAGE_KEY));
  } catch {
    return resolveAppMode(null);
  }
}

export function useAppMode(locale: Locale) {
  const page = useToolPage();
  const [homeMode] = useState(getInitialAppMode);
  const appMode = page?.mode ?? homeMode;

  useEffect(() => {
    if (!page) return;
    if (page.locale !== locale) {
      navigateToTool(getToolPage(page.mode, locale), true);
      return;
    }
    const { title, tags } = toolMetadata(page);
    // Keep the initial document untouched on direct loads. Restore it on Back.
    if (document.title === title) return;
    const previousTitle = document.title;
    const previous = [...document.head.querySelectorAll(
      'meta[name="description"], link[rel="canonical"], link[rel="alternate"][hreflang]',
    )];
    const next = tags.map(({ tag, attrs }) => {
      const node = document.createElement(tag);
      for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
      return node;
    });
    document.title = title;
    previous.forEach(node => node.remove());
    document.head.append(...next);
    return () => {
      document.title = previousTitle;
      next.forEach(node => node.remove());
      document.head.append(...previous);
    };
  }, [page, locale]);

  const setAppMode = useCallback((nextMode: AppMode) => {
    navigateToTool(getToolPage(nextMode, locale));

    try {
      localStorage.setItem(APP_MODE_STORAGE_KEY, nextMode);
    } catch {
      // Navigation still works when browser storage is unavailable.
    }
  }, [locale]);

  return { appMode, setAppMode, page };
}
