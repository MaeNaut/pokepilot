import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import {
  translateGameName,
  translateGameDescription,
  translateMoveTag,
  translatePokemonFormName,
  translatePokemonName,
  type Locale,
} from "./gameTranslations";
import { useToolPage } from "../appMode/useToolPage";
import { getUiTranslation } from "./translations";
import {
  LocalizationContext,
  type LocalizationContextValue,
} from "./LocalizationContext";

const LOCALE_STORAGE_KEY = "pokepilot:locale";

function readStoredLocale(): Locale | null {
  try {
    const stored = localStorage.getItem(LOCALE_STORAGE_KEY);
    return stored === "en" || stored === "ko" ? stored : null;
  } catch {
    return null;
  }
}

export function LocalizationProvider({ children }: { children: ReactNode }) {
  const [savedLocale, setLocaleState] = useState(readStoredLocale);
  const page = useToolPage();
  const locale = savedLocale ?? page?.locale ?? (navigator.language.toLowerCase().startsWith("ko") ? "ko" : "en");

  const setLocale = useCallback((nextLocale: Locale) => {
    setLocaleState(nextLocale);

    try {
      localStorage.setItem(LOCALE_STORAGE_KEY, nextLocale);
    } catch {
      // The in-memory preference still works for this session.
    }
  }, []);

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  const value = useMemo<LocalizationContextValue>(() => {
    return {
      locale,
      setLocale,
      t: (key, variables) => getUiTranslation(locale, key, variables),
      gameName: (category, id, fallback) =>
        translateGameName(locale, category, id, fallback),
      gameDescription: (category, id, fallback) =>
        translateGameDescription(locale, category, id, fallback),
      moveTag: (tag) => translateMoveTag(locale, tag),
      pokemonName: (options) => translatePokemonName(locale, options),
      pokemonFormName: (pokemonId, fallback) =>
        translatePokemonFormName(locale, pokemonId, fallback),
    };
  }, [locale, setLocale]);

  return (
    <LocalizationContext.Provider value={value}>
      {children}
    </LocalizationContext.Provider>
  );
}
