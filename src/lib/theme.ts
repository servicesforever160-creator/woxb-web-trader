export type Theme = "light" | "dark";
export type ThemePreference = Theme | "system";

export const THEME_COOKIE = "paxivo-theme";
export const THEME_STORAGE_KEY = "paxivo-theme";
export const THEME_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;

export function readThemePreference(value: string | null | undefined): ThemePreference | undefined {
  return value === "light" || value === "dark" || value === "system" ? value : undefined;
}
