import { useEffect, useMemo, useState } from "react";
import { fetchMarketHistory } from "@/src/terminal/utils/fetchMarketHistory";
import type { Candle } from "@/src/types/market";
import { TIMEFRAMES } from "../constants/chart";
import type { ChartCandle } from "../types/chart";
import type { MarketCandle } from "../utils/liveCandles";
import { volumePlot } from "../utils/volume24h";

export function useVolume24h(
  enabled: boolean, symbol: string, interval: number, candles: MarketCandle[], chart: ChartCandle[],
) {
  const [minutes, setMinutes] = useState<Candle[]>([]);
  const [recent, setRecent] = useState<Candle[]>([]);
  const reported = enabled && candles.some(c => c.volume > 0);
  const needMinutes = enabled && interval > 60 && candles.length > 0 && !reported;
  const latest = candles.at(-1);
  const liveDate = latest?.tickCount ? latest.date : undefined;
  useEffect(() => {
    if (!needMinutes) return;
    const controller = new AbortController();
    const { signal } = controller;
    // Some feeds only supply volume on the minute interval. Stop immediately
    // on an empty feed, and bound backfill to the latest day plus chart context.
    async function load() {
      let page = await fetchMarketHistory(symbol, "1min", undefined, signal, 1000);
      if (signal.aborted || !page.some(c => c.volume > 0)) return;
      const end = Date.parse(page[page.length - 1].date);
      const start = end - (86400 + 100 * interval) * 1000;
      let all = page;
      for (let i = 1; i < 4 && Date.parse(all[0].date) > start; i++) {
        const cursor = Date.parse(all[0].date);
        page = await fetchMarketHistory(symbol, "1min", cursor, signal, 1000).catch(() => []);
        const older = page.filter(c => Date.parse(c.date) < cursor);
        if (signal.aborted || !older.length) break;
        all = [...older, ...all];
      }
      if (!signal.aborted) setMinutes(all);
    }
    load().catch(() => { /* Live tick counts remain available when history is unavailable. */ });
    return () => controller.abort();
  }, [needMinutes, symbol, interval]);

  // The socket only carries prices. Refresh the latest completed buckets from
  // history once per new live candle, without reloading the whole day.
  const source = reported ? Object.entries(TIMEFRAMES).find(([, frame]) => frame.seconds === interval)?.[0]
    : needMinutes && minutes.length ? "1min" : undefined;
  useEffect(() => {
    if (!liveDate || !source) return;
    const controller = new AbortController();
    fetchMarketHistory(symbol, source, undefined, controller.signal, 100).then(page => {
      if (controller.signal.aborted || !page.length) return;
      const store = reported ? setRecent : setMinutes;
      store(prev => [...prev.filter(c => c.date < page[0].date), ...page].slice(-4000));
    }).catch(() => { /* Keep the previous history until the next candle. */ });
    return () => controller.abort();
  }, [source, liveDate, reported, symbol]);

  return useMemo(() => {
    if (!enabled) return;
    if (!reported || !recent.length) return volumePlot(candles, chart, interval, minutes);
    const updates = new Map(recent.map(c => [c.date, c.volume]));
    const refreshed = candles.map(c => ({ ...c, volume: updates.get(c.date) ?? c.volume }));
    return volumePlot(refreshed, chart, interval, minutes);
  }, [enabled, reported, candles, chart, interval, minutes, recent]);
}
