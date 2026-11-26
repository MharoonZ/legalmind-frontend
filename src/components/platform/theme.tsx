"use client";
import { useSyncExternalStore } from "react";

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
function current() {
  return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
}
export function ThemeToggle() {
  const theme = useSyncExternalStore(subscribe, current, () => "light");
  return (
    <button
      className="lm-theme-toggle"
      type="button"
      aria-label={
        theme === "dark" ? "Switch to light mode" : "Switch to dark mode"
      }
      title={theme === "dark" ? "Light mode" : "Dark mode"}
      onClick={() => {
        const next = theme === "dark" ? "light" : "dark";
        document.documentElement.dataset.theme = next;
        try {
          localStorage.setItem("legalmind-theme", next);
        } catch {}
        window.dispatchEvent(new Event("legalmind-theme"));
      }}
    >
      <svg
        width="20"
        height="20"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        aria-hidden="true"
      >
        {theme === "dark" ? (
          <>
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5" />
          </>
        ) : (
          <path d="M20.5 14A9 9 0 0 1 10 3.5 9 9 0 1 0 20.5 14Z" />
        )}
      </svg>
      <span className="sr-only">
        {theme === "dark" ? "Light mode" : "Dark mode"}
      </span>
    </button>
  );
}
