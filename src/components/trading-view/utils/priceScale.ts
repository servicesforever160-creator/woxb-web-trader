import type { ChartCandle } from "../types/chart";

export const modes = ["Regular", "Logarithmic", "Percent", "Indexed to 100"] as const;
export const scaleDefaults = {
  mode: 0, left: false, invert: false, priceOnly: false, plus: true, align: true,
  lastLabel: true, symbolName: false, bidAskLabels: false, indicatorLabels: true,
  extremesLabels: false, averageLabel: false, previousLabel: false,
  lastLine: true, bidAskLines: false, indicatorLines: false, extremesLines: false,
  averageLine: false, previousLine: false,
  top: 20, bottom: 10, weekdays: false, twelveHour: false, seconds: false,
};
export type ScaleOptions = typeof scaleDefaults;
export type Toggle = Exclude<keyof ScaleOptions, "mode" | "top" | "bottom">;

export function readScaleOptions(raw: string): ScaleOptions {
  const options = { ...scaleDefaults };
  try {
    const saved = JSON.parse(raw);
    for (const key of Object.keys(options) as (keyof ScaleOptions)[]) {
      if (typeof options[key] === "boolean" && typeof saved?.[key] === "boolean") {
        Object.assign(options, { [key]: saved[key] });
      }
    }
    if (Number.isInteger(saved?.mode) && modes[saved.mode]) options.mode = saved.mode;
    for (const key of ["top", "bottom"] as const) {
      if (Number.isInteger(saved?.[key]) && saved[key] >= 0 && saved[key] <= 45) options[key] = saved[key];
    }
  } catch {
    // A corrupted preference must not block the chart.
  }
  return options;
}

export function visiblePrices(candles: ChartCandle[], from: number, to: number) {
  const start = Math.max(0, Math.ceil(from));
  const end = Math.min(candles.length - 1, Math.floor(to));
  if (start > end) return;
  let high = -Infinity, low = Infinity, total = 0;
  for (let i = start; i <= end; i++) {
    high = Math.max(high, candles[i].high);
    low = Math.min(low, candles[i].low);
    total += candles[i].close;
  }
  return { high, low, average: total / (end - start + 1) };
}

export function previousDayClose(candles: ChartCandle[]) {
  const latest = candles.at(-1);
  if (!latest) return;
  const day = Math.floor(latest.time / 86400) * 86400;
  return candles.findLast(bar => bar.time < day)?.close;
}

// Price units covered by one bar width at the current vertical zoom.
export function priceBarRatio(span: number, height: number, spacing: number) {
  const ratio = span * spacing / height;
  return Number.isFinite(ratio) && ratio > 0 ? ratio : null;
}

export function lockedRange(center: number, ratio: number, height: number, spacing: number) {
  const radius = ratio * height / (2 * spacing);
  if (!Number.isFinite(center) || !Number.isFinite(radius) || radius <= 0) return;
  return { from: center - radius, to: center + radius };
}
