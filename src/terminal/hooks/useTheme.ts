import { useLayoutEffect, useState, useSyncExternalStore } from "react";

export type Theme = "light" | "dark";
export type ThemePreference = Theme | "system";

const THEME_KEY = "paxivo-theme";
const DARK_QUERY = "(prefers-color-scheme: dark)";

function getLaunchTheme(): Theme | undefined {
  if (window.location.hash === "#woxb-theme=dark") return "dark";
  if (window.location.hash === "#woxb-theme=light") return "light";
}

function getPreference(): ThemePreference {
  const launchTheme = getLaunchTheme();
  if (launchTheme) return launchTheme;

  const saved = localStorage.getItem(THEME_KEY);
  if (saved === "gold") return "light";
  return saved === "light" || saved === "dark" ? saved : "system";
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
  const theme = preference === "system" ? systemTheme : preference;

  // Consume the Client theme once so later manual changes survive a reload.
  useLayoutEffect(() => {
    const launchTheme = getLaunchTheme();
    if (!launchTheme) return;
    localStorage.setItem(THEME_KEY, launchTheme);
    const url = new URL(window.location.href);
    url.hash = "";
    window.history.replaceState(window.history.state, "", url);
  }, []);

  // The chart reads the inherited dashboard colors in its mount effect.
  useLayoutEffect(() => {
    const root = document.documentElement;
    const wasDark = root.classList.contains("dark");
    root.setAttribute("data-terminal-theme-switch", "");
    root.classList.toggle("dark", theme === "dark");
    // Commit the new colors together before restoring normal hover transitions.
    void getComputedStyle(document.body).backgroundColor;
    root.removeAttribute("data-terminal-theme-switch");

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
