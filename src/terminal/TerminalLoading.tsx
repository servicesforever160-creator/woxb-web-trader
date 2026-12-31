"use client";

import { motion, useReducedMotion } from "framer-motion";
import Image from "next/image";

function Artwork({ name }: { name: "chart" | "orbit" }) {
  const width = name === "chart" ? 480 : 64;
  const height = name === "chart" ? 180 : 64;

  return ["light", "dark"].map(theme => {
    const path = `/assets/gifs/web-trader-${name}${theme === "light" ? "-light" : ""}`;
    return (
      <picture key={theme} className={theme === "light" ? "block dark:hidden" : "hidden dark:block"}>
        <source media="(prefers-reduced-motion: no-preference)" srcSet={path + ".gif"} />
        <Image src={path + "-poster.png"} alt="" width={width} height={height} unoptimized />
      </picture>
    );
  });
}

export default function TerminalLoading() {
  const reduceMotion = useReducedMotion();

  return (
    <main className="grid min-h-svh place-items-center bg-background p-6 font-sans text-card-foreground
      [background-image:radial-gradient(ellipse_at_50%_38%,color-mix(in_srgb,var(--primary)_10%,var(--background)),var(--background)_65%)]">
      <motion.section
        className="w-full max-w-[528px] rounded-3xl border border-border bg-card p-[clamp(14px,4vw,23px)] shadow-xl dark:shadow-black/50"
        initial={reduceMotion ? false : { y: 8 }}
        animate={{ y: 0 }}
        transition={{ duration: 0.4, ease: "easeOut" }}
        aria-labelledby="trader-loading-title"
      >
        <header className="mb-4 flex items-center justify-between gap-3 text-[13px] text-muted-foreground">
          <span className="flex items-center gap-2 font-semibold text-card-foreground">
            <Image src="/assets/logos-light/woxb-mark.png" alt="" width={28} height={28} className="dark:hidden" />
            <Image src="/assets/logos-dark/woxb-mark.png" alt="" width={28} height={28} className="hidden dark:block" />
            Woxb
          </span>
          Web Trader
        </header>
        <div className="relative overflow-hidden rounded-xl border border-border bg-background-muted [&_img]:w-full">
          <Artwork name="chart" />
          <motion.div
            aria-hidden="true"
            className="absolute inset-0 motion-reduce:hidden [background:linear-gradient(90deg,transparent_40%,color-mix(in_srgb,var(--primary)_12%,transparent)_50%,transparent_60%)]"
            initial={false}
            animate={reduceMotion ? undefined : { x: ["-100%", "100%"] }}
            transition={{ duration: 3, repeat: Infinity, ease: "linear" }}
          />
        </div>
        <div className="mt-4 flex items-center gap-3.5" role="status">
          <div className="size-[46px] shrink-0">
            <Artwork name="orbit" />
          </div>
          <div>
            <h1 id="trader-loading-title" className="woxb-panel-title text-[clamp(17px,4vw,22px)] font-semibold">
              Loading Web Trader
            </h1>
            <p className="mt-1 text-[13px] text-muted-foreground">Preparing your workspace…</p>
          </div>
        </div>
      </motion.section>
    </main>
  );
}
