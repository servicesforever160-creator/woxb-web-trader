import { Badge } from "@/src/components/ui/badge";
import { useState } from "react";

const format = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 2, maximumFractionDigits: 3, signDisplay: "exceptZero",
});

export function FloatingProfit({ value, currency }: { value?: string; currency?: string }) {
  const amount = value?.trim() ? Number(value) : NaN;
  if (!Number.isFinite(amount)) return null;
  return <Badge variant="outline" className="floating-profit border-0 text-inherit" data-sign={Math.sign(amount)} title={value + " " + (currency ?? "")}>
    {format.format(amount)} {currency}
  </Badge>;
}

// Only keep distinct live valuations from the current visible account session.
export function useProfitSamples(floating?: string) {
  const value = floating?.trim() ? Number(floating) : NaN;
  const [samples, setSamples] = useState<number[]>([]);
  if (!Number.isFinite(value)) {
    if (samples.length) setSamples([]);
  } else if (samples.at(-1) !== value) {
    setSamples([...samples.slice(-47), value]);
  }
  return samples;
}

export function ProfitTrace({ samples }: { samples: number[] }) {
  if (samples.length < 2) return null;
  const low = Math.min(...samples);
  const span = Math.max(...samples) - low;
  const points = samples.map((v, i) => [i * 70 / (samples.length - 1), 23 - (v - low) * 20 / span].join(",")).join(" ");
  return <svg className="profit-trace" width="72" height="26" viewBox="-1 0 72 26" data-sign={Math.sign(samples[samples.length - 1])}
    role="img" aria-label="Recent floating profit and loss">
    <polyline fill="none" points={points} stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
  </svg>;
}
