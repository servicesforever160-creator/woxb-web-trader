"use client";

import { ThemeProvider as NextThemesProvider } from "next-themes";
import { THEME_STORAGE_KEY, type ThemePreference } from "@/src/lib/theme";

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
  // Seed the provider's storage before its first-paint script reads it.
  const storageKey = JSON.stringify(THEME_STORAGE_KEY);
  const initialValue = JSON.stringify(initialTheme);
  const initializeTheme = initialTheme
    ? `localStorage.setItem(${storageKey},${initialValue})`
    : `if(localStorage.getItem(${storageKey})==="gold")localStorage.setItem(${storageKey},"light")`;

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
