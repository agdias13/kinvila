import { createContext, useContext } from "react";
import { en, type Strings } from "./en.ts";
import { pt } from "./pt.ts";

/** The languages the dashboard speaks. Adding one is a new file with the shape of `en.ts`, listed here. */
export const LANGUAGES = { en, pt } satisfies Record<string, Strings>;
export type Language = keyof typeof LANGUAGES;

const LANGUAGE_KEY = "kinvila.language";

/** The language chosen on this device, or else the browser's, or else English. */
export function startingLanguage(): Language {
  try {
    const saved = window.localStorage.getItem(LANGUAGE_KEY);
    if (saved && saved in LANGUAGES) return saved as Language;
  } catch {
    // No storage: go by the browser.
  }
  for (const wanted of navigator.languages ?? [navigator.language]) {
    const short = wanted.toLowerCase().split("-")[0]!;
    if (short in LANGUAGES) return short as Language;
  }
  return "en";
}

let current: Strings = en;

/** Switches the language and remembers the choice on this device. */
export function applyLanguage(language: Language, remember: boolean): Strings {
  current = LANGUAGES[language];
  document.documentElement.lang = current.locale;
  if (remember) {
    try {
      window.localStorage.setItem(LANGUAGE_KEY, language);
    } catch {
      // The choice just will not be remembered.
    }
  }
  return current;
}

/** The texts in the current language, for code outside React such as the API client. */
export function strings(): Strings {
  return current;
}

export const StringsContext = createContext<{ t: Strings; language: Language; setLanguage: (language: Language) => void }>({
  t: en,
  language: "en",
  setLanguage: () => undefined,
});

/** The texts in the current language. */
export function useT(): Strings {
  return useContext(StringsContext).t;
}

export type { Strings };
