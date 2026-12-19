import { useEffect, useState, useSyncExternalStore } from "react";

export type Theme = "light" | "dark";
export type ThemePreference = Theme | "system" | "gold";

const THEME_KEY = "paxivo-theme";
const DARK_QUERY = "(prefers-color-scheme: dark)";

function getPreference(): ThemePreference {
  const saved = localStorage.getItem(THEME_KEY);
  return saved === "light" || saved === "dark" || saved === "gold" ? saved : "system";
}

function getSystemTheme(): Theme {
  return window.matchMedia(DARK_QUERY).matches ? "dark" : "light";
}

function subscribeToSystemTheme(onChange: () => void) {
  const query = window.matchMedia(DARK_QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

export function useTheme() {
  const [preference, setPreference] = useState(getPreference);
  const systemTheme = useSyncExternalStore(subscribeToSystemTheme, getSystemTheme);
  const theme = preference === "system" ? systemTheme : preference === "gold" ? "light" : preference;

  useEffect(() => {
    const root = document.documentElement;
    const wasDark = root.classList.contains("dark");
    root.classList.toggle("dark", theme === "dark");

    return () => {
      root.classList.toggle("dark", wasDark);
    };
  }, [theme]);

  function selectTheme(next: ThemePreference) {
    if (next === "system") localStorage.removeItem(THEME_KEY);
    else localStorage.setItem(THEME_KEY, next);
    setPreference(next);
  }

  const toggleTheme = () => selectTheme(theme === "dark" ? "light" : "dark");
  return { theme, preference, selectTheme, toggleTheme };
}
