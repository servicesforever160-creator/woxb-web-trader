import type { Candle, MarketTick } from "@/src/types/market";
import type { UTCTimestamp } from "lightweight-charts";
import type { ChartCandle, LiveCandle } from "../types/chart";

export function applyMarketTick(candles: LiveCandle[], tick: MarketTick, intervalSeconds: number, retain = 100): LiveCandle[] {
  const { price, timestamp } = tick;
  if (typeof timestamp !== "number" || !Number.isFinite(timestamp) || !Number.isFinite(price)) {
    console.log("[Market chart] Skipped tick with invalid price or timestamp", tick);
    return candles;
  }

  const start = Math.floor(timestamp / intervalSeconds) * intervalSeconds;
  const date = new Date(start * 1000);
  if (!Number.isFinite(date.getTime()) || timestamp <= 0) {
    console.log("[Market chart] Skipped tick with invalid candle date", tick);
    return candles;
  }

  const candleDate = date.toISOString();
  const latest = candles.at(-1);
  if (latest && candleDate < latest.date) return candles;

  if (latest?.date === candleDate) {
    return [...candles.slice(0, -1), {
      ...latest,
      high: Math.max(latest.high, price),
      low: Math.min(latest.low, price),
      close: timestamp >= latest.lastTick ? price : latest.close,
      tickCount: latest.tickCount + 1,
      lastTick: Math.max(timestamp, latest.lastTick),
    }];
  }

  // Hiding the indicator must not discard the history already on screen.
  const capacity = Math.max(100, retain, candles.length);
  return [...candles.slice(1 - capacity), {
    date: candleDate,
    open: price,
    high: price,
    low: price,
    close: price,
    volume: 0,
    tickCount: 1,
    lastTick: timestamp,
  }];
}

export type MarketCandle = Candle & { tickCount?: number };

export function mergeLiveCandles(history: Candle[], live: LiveCandle[]): MarketCandle[] {
  if (!live.length) return history;

  const candles: MarketCandle[] = [...history];

  for (const candle of live) {
    const latest = candles.at(-1);
    const time = Date.parse(candle.date);
    const latestTime = latest ? Date.parse(latest.date) : -Infinity;

    if (latest && time === latestTime) {
      candles[candles.length - 1] = {
        ...latest,
        high: Math.max(latest.high, candle.high),
        low: Math.min(latest.low, candle.low),
        close: candle.close,
        tickCount: candle.tickCount,
      };
    } else if (time > latestTime) {
      candles.push(candle);
    }
  }

  return candles;
}

// History and completed live candles keep their identity between ticks.
const converted = new WeakMap<Candle, ChartCandle>();

export function toChartCandles(candles: MarketCandle[]) {
  const bars: ChartCandle[] = [];
  let ordered = true;
  for (const candle of candles) {
    let bar = converted.get(candle);
    if (!bar) {
      const time = Math.floor(Date.parse(candle.date) / 1000) as UTCTimestamp;
      const { open, high, low, close, volume } = candle;
      if (![time, open, high, low, close].every(Number.isFinite)) continue;
      bar = { time, open, high, low, close, volume };
      converted.set(candle, bar);
    }
    if (bars.length && bars[bars.length - 1].time >= bar.time) ordered = false;
    bars.push(bar);
  }
  if (ordered) return bars;
  const unique = new Map(bars.map(bar => [bar.time, bar]));
  return [...unique.values()].sort((a, b) => a.time - b.time);
}
