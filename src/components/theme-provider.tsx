"use client";

import { ThemeProvider as NextThemesProvider } from "next-themes";
import { THEME_COOKIE, THEME_COOKIE_MAX_AGE, THEME_STORAGE_KEY, type ThemePreference } from "@/src/lib/theme";

if (typeof window !== "undefined" && process.env.NODE_ENV === "development") {
  const originalError = console.error;
  console.error = (...args: unknown[]) => {

    if (
      typeof args[0] === "string" &&
      (args[0].includes("Encountered a script tag") ||
        args[0].includes("Created TensorFlow Lite XNNPACK delegate") ||
        args[0].includes("XNNPACK delegate") ||
        args[0].startsWith("INFO:") || args[0].startsWith("W"))
    ) {
      return;
    }

    originalError.apply(console, args);
  };
}

export function ThemeProvider({
  children,
  initialTheme,
}: {
  children: React.ReactNode;
  initialTheme?: ThemePreference;
}) {
  // The Client's theme fragment survives the session redirect. Consume it before first paint.
  const storageKey = JSON.stringify(THEME_STORAGE_KEY);
  const initializeTheme = `(() => {
    const launch = /^#woxb-theme=(light|dark|system)$/.exec(location.hash);
    if (launch) {
      history.replaceState(history.state, "", location.href.split("#")[0]);
      document.cookie = "${THEME_COOKIE}=" + launch[1] + "; Path=/; Max-Age=${THEME_COOKIE_MAX_AGE}; SameSite=Lax"
        + (location.protocol === "https:" ? "; Secure" : "");
    }
    const preference = launch ? launch[1] : ${JSON.stringify(initialTheme ?? null)};
    if (preference) localStorage.setItem(${storageKey}, preference);
    else if (localStorage.getItem(${storageKey}) === "gold") localStorage.setItem(${storageKey}, "light");
  })()`;

  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: `try{${initializeTheme}}catch{}` }} />
      <NextThemesProvider
        attribute="class"
        defaultTheme={initialTheme ?? "system"}
        storageKey={THEME_STORAGE_KEY}
        enableSystem
        enableColorScheme
        disableTransitionOnChange
      >
        {children}
      </NextThemesProvider>
    </>
  );
}
