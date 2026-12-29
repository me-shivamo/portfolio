import { useSyncExternalStore } from "react";

export type Theme = "dark" | "light";

function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributeFilter: ["data-theme"] });
  return () => observer.disconnect();
}

const current = (): Theme =>
  document.documentElement.dataset.theme === "light" ? "light" : "dark";

/** The theme that ThemeToggle has set on the page. */
export const useTheme = () => useSyncExternalStore<Theme>(subscribe, current, () => "dark");
