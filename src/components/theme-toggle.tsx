"use client";

import { useEffect, useSyncExternalStore } from "react";

type Mode = "system" | "light" | "dark";

const MODES: { mode: Mode; label: string }[] = [
  { mode: "system", label: "System" },
  { mode: "light", label: "Light" },
  { mode: "dark", label: "Dark" },
];

const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function readMode(): Mode {
  try {
    const saved = localStorage.getItem("theme");
    return saved === "light" || saved === "dark" ? saved : "system";
  } catch {
    return "system";
  }
}

function applyMode(mode: Mode) {
  const dark = mode === "dark" || (mode === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
}

function setMode(mode: Mode) {
  try {
    localStorage.setItem("theme", mode);
  } catch {
    // Private windows can block storage; the choice still applies to this page.
  }
  applyMode(mode);
  listeners.forEach((listener) => listener());
}

export function ThemeToggle() {
  const current = useSyncExternalStore(subscribe, readMode, () => "system" as Mode);

  // In system mode, follow the computer if it switches while the page is open.
  useEffect(() => {
    const media = matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => applyMode(readMode());
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);

  return (
    <div role="group" aria-label="Color theme" className="flex rounded-lg border border-black/10 p-0.5 dark:border-white/15">
      {MODES.map(({ mode, label }) => (
        <button
          key={mode}
          type="button"
          aria-pressed={current === mode}
          onClick={() => setMode(mode)}
          className={`rounded-md px-2.5 py-1 text-xs font-medium ${
            current === mode
              ? "bg-foreground text-background"
              : "text-zinc-600 hover:text-black dark:text-zinc-400 dark:hover:text-white"
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
