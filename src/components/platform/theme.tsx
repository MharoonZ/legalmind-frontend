"use client";
import { useSyncExternalStore } from "react";
import { Icon } from "./icons";

function subscribe(listener: () => void) {
  const storage = (event: StorageEvent) => {
    if (event.key === "legalmind-theme") {
      document.documentElement.dataset.theme =
        event.newValue === "dark" ? "dark" : "light";
      listener();
    }
  };
  window.addEventListener("legalmind-theme", listener);
  window.addEventListener("storage", storage);
  return () => {
    window.removeEventListener("legalmind-theme", listener);
    window.removeEventListener("storage", storage);
  };
}
function current(): "light" | "dark" {
  return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
}
export function setTheme(next: "light" | "dark") {
  document.documentElement.dataset.theme = next;
  try {
    localStorage.setItem("legalmind-theme", next);
  } catch {}
  window.dispatchEvent(new Event("legalmind-theme"));
}
/** Current theme, kept in sync across tabs and with the pre-paint script. */
export function useTheme() {
  return useSyncExternalStore(subscribe, current, () => "light" as const);
}
export function ThemeToggle() {
  const theme = useTheme();
  const label =
    theme === "dark" ? "Switch to light mode" : "Switch to dark mode";
  return (
    <button
      className="lm-icon-button lm-theme-toggle"
      type="button"
      aria-label={label}
      title={theme === "dark" ? "Light mode" : "Dark mode"}
      onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
    >
      <Icon name={theme === "dark" ? "sun" : "moon"} size={19} />
    </button>
  );
}
