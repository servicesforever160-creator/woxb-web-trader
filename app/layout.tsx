import type { Metadata } from "next";
import { cookies } from "next/headers";
import { Poppins } from "next/font/google";
import "./globals.css";
import { cn } from "@/src/lib/utils";
import { Toaster } from "@/src/components/ui/toast";
import { ThemeProvider } from "@/src/components/theme-provider";
import { readThemePreference, THEME_COOKIE } from "@/src/lib/theme";

const poppins = Poppins({
  variable: "--font-poppins",
  subsets: ["latin"],
  weight: ["300", "400", "500", "600", "700", "800", "900"],
});

const appName = process.env.NEXT_PUBLIC_APP_NAME?.trim() || "Woxb";

export const metadata: Metadata = {
  title: `${appName} WebTrader`,
  description: `${appName} trading terminal`,
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const cookieStore = await cookies();
  const theme = readThemePreference(cookieStore.get(THEME_COOKIE)?.value);

  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={cn("h-full antialiased font-sans", poppins.variable)}
    >
      <body className="min-h-full flex flex-col font-sans">
        <ThemeProvider initialTheme={theme}>
          <Toaster>{children}</Toaster>
        </ThemeProvider>
      </body>
    </html>
  );
}
