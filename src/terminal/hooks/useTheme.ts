import { useLayoutEffect } from "react";
import { useTheme as useNextTheme } from "next-themes";
import { readThemePreference, THEME_COOKIE, THEME_COOKIE_MAX_AGE, type Theme, type ThemePreference } from "@/src/lib/theme";

export type { Theme, ThemePreference } from "@/src/lib/theme";

export function useTheme() {
  const { theme: selected, resolvedTheme, setTheme } = useNextTheme();
  const preference = readThemePreference(selected) ?? "system";
  const theme: Theme = resolvedTheme === "dark" ? "dark" : "light";

  // Commit the palette before the chart and view transition read computed colors.
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.setAttribute("data-terminal-theme-switch", "");
    root.classList.remove(theme === "dark" ? "light" : "dark");
    root.classList.add(theme);
    root.style.colorScheme = theme;
    void getComputedStyle(document.body).backgroundColor;
    root.removeAttribute("data-terminal-theme-switch");
  }, [theme]);

  function selectTheme(next: ThemePreference) {
    const secure = window.location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `${THEME_COOKIE}=${next}; Path=/; Max-Age=${THEME_COOKIE_MAX_AGE}; SameSite=Lax${secure}`;
    setTheme(next);
  }

  const toggleTheme = () => selectTheme(theme === "dark" ? "light" : "dark");
  return { theme, preference, selectTheme, toggleTheme };
}
