import type { IChartApi, Time, UTCTimestamp } from "lightweight-charts";
import type { ChartCandle } from "../types/chart";

// Each pane can have a different style and history, even for the same symbol.
const timelines = new WeakMap<IChartApi, { start: number; end: number; bars: ChartCandle[] }>();

export function setPriceTimeline(chart: IChartApi, market: ChartCandle[], bars: ChartCandle[]) {
  if (!market.length || market === bars || !bars.length) {
    timelines.delete(chart);
    return;
  }
  timelines.set(chart, { start: market[0].time, end: market[market.length - 1].time, bars });
}

// Project saved anchors and entry markers without changing their original timestamps.
export function timeCoordinate(chart: IChartApi, time: Time) {
  const scale = chart.timeScale();
  const exact = scale.timeToCoordinate(time);
  if (exact !== null || typeof time !== "number") return exact;
  const timeline = timelines.get(chart);
  // Multiple Renko bricks from one interval have distinct subsecond keys.
  const source = Math.floor(time) as UTCTimestamp;
  if (!timeline) return source === time ? null : scale.timeToCoordinate(source);
  if (source < timeline.start || source > timeline.end) return null;

  const index = scale.timeToIndex(source, true);
  if (index === null) return null;
  const right = timeline.bars[index];
  const left = timeline.bars[index - 1];
  if (!right) return null;
  const x = scale.timeToCoordinate(right.time);
  if (!left || source >= right.time) return x;
  const fraction = (source - left.time) / (right.time - left.time);
  return x === null ? null : x - (1 - fraction) * scale.options().barSpacing;
}
