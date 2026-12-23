import { useState } from "react";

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
