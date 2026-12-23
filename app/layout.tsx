import type { Metadata } from "next";
import { Poppins } from "next/font/google";
import "./globals.css";
import { cn } from "@/src/lib/utils";
import { Toaster } from "@/src/components/ui/toast";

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

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={cn("h-full antialiased font-sans", poppins.variable)}
    >
      <body className="min-h-full flex flex-col font-sans">
        <Toaster>{children}</Toaster>
      </body>
    </html>
  );
}
