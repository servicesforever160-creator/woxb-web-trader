import type { UTCTimestamp } from "lightweight-charts";
import { INDICATORS } from "../constants/indicators";
import type { ChartCandle } from "../types/chart";
import type { IndicatorPlot } from "../types/indicators";
import type { MarketCandle } from "./liveCandles";

// Project the source onto the chart timeline, including charts with synthetic bricks.
// A quote count is a separate unit. Never add it to reported volume.
export function volumePlot(
  candles: MarketCandle[], chart: ChartCandle[], interval: number, minutes: MarketCandle[],
): IndicatorPlot {
  const reported = candles.some(c => c.volume > 0);
  const useMinutes = !reported && minutes.some(c => c.volume > 0);
  const ticks = !reported && !useMinutes;
  const source = useMinutes ? minutes : candles;
  const bars = source.map(c => ({
    ...c, time: Math.floor(Date.parse(c.date) / 1000) as UTCTimestamp,
    volume: ticks ? c.tickCount ?? 0 : c.volume,
  }));
  const [plot] = INDICATORS.volume24h.calculate(bars, 0);
  const first = bars.findIndex(b => b.volume > 0);
  const title = !ticks ? "24H vol" : first < 0 ? "24H vol · Waiting for volume" : "24H vol · Live ticks";
  let index = -1;
  const values = chart.map(({ time }) => {
    const end = Math.floor(time) + interval;
    while (index + 1 < bars.length && bars[index + 1].time < end) index++;
    if (index < 0 || first < 0 || (ticks && index < first) || bars[index].time < Math.floor(time)) return NaN;
    return plot.values[index];
  });
  return { ...plot, title, values };
}
