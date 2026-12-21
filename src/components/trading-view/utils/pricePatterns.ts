import type { ChartCandle, ChartSettings } from "../types/chart";
import { rma } from "./indicatorMath";
import { trueRange } from "./indicatorStudies";

export function priceChartType(type: ChartSettings["type"]) {
  return type === "renko" || type === "lineBreak" || type === "kagi" || type === "pointFigure" ? type : undefined;
}

export const ATR_PERIOD = 14;

export function reversalAtr(bars: ChartCandle[]) {
  // The current interval can still be forming. Use the same Wilder ATR as the indicator.
  if (bars.length <= ATR_PERIOD) return;
  const atr = rma(trueRange(bars.slice(0, -1)), ATR_PERIOD).at(-1);
  if (atr && Number.isFinite(atr) && atr > 0) return atr;
}

export function atrBoxSize(bars: ChartCandle[], precision: number) {
  const atr = reversalAtr(bars);
  if (!atr) return;
  const scale = 10 ** precision;
  return Math.max(1, Math.round(atr * scale)) / scale;
}

export function heikinAshi(candles: ChartCandle[]) {
  let previous: ChartCandle | undefined;
  return candles.map(bar => {
    const open = previous ? (previous.open + previous.close) / 2 : (bar.open + bar.close) / 2;
    const close = (bar.open + bar.high + bar.low + bar.close) / 4;
    previous = { ...bar, open, close, high: Math.max(bar.high, open), low: Math.min(bar.low, open) };
    return previous;
  });
}

export const LINE_BREAK_COUNT = 3;

export function lineBreak(candles: ChartCandle[]) {
  const lines: ChartCandle[] = [];
  let volume = 0;
  for (const { time, close, volume: barVolume } of candles) {
    volume += barVolume;
    const last = lines.at(-1);
    let open = last?.close ?? candles[0].open;
    if (close === open) continue;
    if (last && (close > open) !== (last.close > last.open)) {
      // Reverse only beyond the last three printed lines, including their opening edges.
      const breaksRange = lines.slice(-LINE_BREAK_COUNT).every(line =>
        close > open ? close > line.high : close < line.low);
      if (!breaksRange) continue;
      open = last.open;
    }
    lines.push({ time, open, close, high: Math.max(open, close), low: Math.min(open, close), volume });
    volume = 0;
  }
  return lines;
}

export const PNF_REVERSAL = 3;

export function pointFigure(candles: ChartCandle[], size: number, precision: number) {
  const columns: ChartCandle[] = [];
  const scale = 10 ** precision;
  const box = Math.round(size * scale);
  if (!candles.length || !(box > 0)) return columns;
  // Anchor the grid to tick multiples so loading earlier history keeps the same price levels.
  let level = Math.round(candles[0].open * scale / box);
  let trend = 0;
  let volume = 0;
  for (const bar of candles) {
    volume += bar.volume;
    const distance = Math.round(bar.close * scale) - level * box;
    const direction = Math.sign(distance);
    const count = Math.floor(Math.abs(distance) / box);
    if (!count || (trend && direction !== trend && count < PNF_REVERSAL)) continue;
    // The first symbol of a reversal sits one box away from the preceding extreme.
    const open = (level + direction) * box / scale;
    level += count * direction;
    const close = level * box / scale;
    const last = columns.at(-1);
    if (last && trend === direction) {
      last.close = close;
      last.high = Math.max(last.open, close);
      last.low = Math.min(last.open, close);
      last.volume += volume;
    } else {
      columns.push({
        time: bar.time, open, close, high: Math.max(open, close), low: Math.min(open, close), volume,
        customValues: { pnfStep: direction * box / scale },
      });
    }
    volume = 0;
    trend = direction;
  }
  return columns;
}

export function kagi(candles: ChartCandle[], reversal: number) {
  const legs: ChartCandle[] = [];
  if (!candles.length || !(reversal > 0)) return legs;
  let volume = 0;
  for (const { time, close, volume: barVolume } of candles) {
    volume += barVolume;
    const last = legs.at(-1);
    const open = last?.close ?? candles[0].open;
    const move = close - open;
    if (last && move * (last.close - last.open) > 0) {
      // Keep the column's original time as the current leg extends.
      last.close = close;
      last.high = Math.max(last.open, close);
      last.low = Math.min(last.open, close);
      last.volume += volume;
    } else {
      const tolerance = Number.EPSILON * Math.max(Math.abs(open), Math.abs(close));
      if (!move || Math.abs(move) + tolerance < reversal) continue;
      legs.push({ time, open, close, high: Math.max(open, close), low: Math.min(open, close), volume });
    }
    volume = 0;
  }

  // Carry the color through reversals until a prior shoulder or waist is broken.
  let up = false;
  for (const [i, leg] of legs.entries()) {
    const rising = leg.close > leg.open;
    const pivot = legs[i - 2]?.close ?? legs[0].open;
    if (rising ? leg.close > pivot : leg.close < pivot) up = rising;
    leg.customValues = { kagiUp: up };
  }
  return legs;
}
