import type { Metadata } from "next";
import Image from "next/image";
import { notFound } from "next/navigation";

export const metadata: Metadata = {
  title: "Coming soon | WebTrader",
  description: "The WebTrader trading terminal is coming soon.",
  robots: { index: false, follow: false },
};

const candles = [
  { level: 21, height: 18 },
  { level: 27, height: 26 },
  { level: 23, height: 15 },
  { level: 32, height: 26 },
  { level: 42, height: 32 },
  { level: 38, height: 19 },
  { level: 50, height: 29 },
  { level: 57, height: 23 },
  { level: 53, height: 18 },
  { level: 66, height: 31 },
  { level: 75, height: 25 },
];

export default function ComingSoonPage() {
  if (process.env.NEXT_PUBLIC_ENV !== "development") {
    notFound();
  }

  const appName = process.env.NEXT_PUBLIC_APP_NAME?.trim();

  return (
    <main className="grid min-h-svh place-items-center bg-background px-5 py-10 text-foreground sm:px-8">
      <section
        aria-labelledby="coming-soon-title"
        className="grid w-full max-w-5xl overflow-hidden rounded-4xl border border-border bg-card shadow-xl shadow-foreground/5 md:grid-cols-[1.1fr_1fr]"
      >
        <div className="flex flex-col justify-center px-7 py-12 sm:p-14 lg:p-16">
          <div className="mb-10 flex items-center gap-3 text-sm font-semibold">
            <div className="grid size-11 place-items-center rounded-xl border border-border bg-background-muted">
              <Image
                src="/assets/logos-light/logo-short.png"
                alt=""
                width={26}
                height={26}
                className="size-6 object-contain dark:hidden"
              />
              <Image
                src="/assets/logos-dark/logo-short.png"
                alt=""
                width={26}
                height={26}
                className="hidden size-6 object-contain dark:block"
              />
            </div>
            <span>{appName ? `${appName} WebTrader` : "WebTrader"}</span>
          </div>

          <div
            aria-hidden="true"
            className="mb-4 h-1 w-10 rounded-full bg-primary"
          />

          <h1
            id="coming-soon-title"
            className="font-heading text-5xl leading-tight tracking-tight lg:text-6xl"
          >
            Coming soon
          </h1>

          <p className="mt-5 max-w-sm text-base leading-relaxed text-muted-foreground">
            We’re getting WebTrader ready. Soon you’ll be able to follow the
            markets, place trades, and manage your positions in one terminal.
          </p>
        </div>

        <div
          aria-hidden="true"
          className="dark relative min-h-52 overflow-hidden bg-background md:min-h-105"
        >
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,var(--accent),transparent_70%)]" />
          <div className="absolute inset-6 rounded-2xl border border-border bg-background-muted/45 sm:inset-8">
            <div className="absolute inset-4 bg-[linear-gradient(to_right,var(--border)_1px,transparent_1px),linear-gradient(to_bottom,var(--border)_1px,transparent_1px)] bg-size-[calc(100%/11)_25%] opacity-40" />
            <div className="absolute inset-4">
              {candles.map(({ level, height }, index) => (
                <div
                  key={level}
                  className="absolute flex w-[5%] -translate-x-1/2 justify-center"
                  style={{
                    bottom: `${level - height / 2}%`,
                    height: `${height}%`,
                    left: `${((index + 0.5) / candles.length) * 100}%`,
                  }}
                >
                  <div className="w-px bg-primary/60" />
                  <div className="absolute inset-x-0 inset-y-1/4 rounded-sm border border-primary/70 bg-primary/75" />
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
