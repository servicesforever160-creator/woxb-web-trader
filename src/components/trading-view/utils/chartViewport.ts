import { MismatchDirection, type IChartApi, type ISeriesApi, type UTCTimestamp } from "lightweight-charts";
import type { ChartViewport } from "@/src/services/api/chart-settings/chart-settings.types";
import { restorePriceRange } from "./priceScale";

function isoTime(time: number) {
  const seconds = Math.floor(time);
  const fraction = (time - seconds).toFixed(7).slice(2);
  return new Date(seconds * 1000).toISOString().replace(".000Z", `.${fraction}Z`);
}

function chartTime(iso: string): UTCTimestamp {
  const seconds = Math.floor(Date.parse(iso) / 1000);
  const fraction = iso.match(/\.(\d+)Z$/)?.[1] ?? "0";
  return (seconds + Number(`0.${fraction}`)) as UTCTimestamp;
}

export function readChartViewport(chart: IChartApi, series: ISeriesApi<"Candlestick">): ChartViewport | undefined {
  const timeScale = chart.timeScale();
  const visible = timeScale.getVisibleLogicalRange();
  if (!visible || !Number.isFinite(visible.from) || !Number.isFinite(visible.to) || visible.from >= visible.to) return;

  const first = series.dataByIndex(Math.ceil(visible.from), MismatchDirection.NearestRight) ?? series.data().at(-1);
  const last = series.dataByIndex(Math.floor(visible.to), MismatchDirection.NearestLeft);
  if (typeof first?.time !== "number") return;
  const anchor = timeScale.timeToIndex(first.time);
  if (anchor === null) return;

  const scale = series.priceScale();
  const bounds = scale.options().autoScale ? null : scale.getVisibleRange();
  const price = bounds && Number.isFinite(bounds.from) && Number.isFinite(bounds.to) && bounds.from < bounds.to
    ? { min: bounds.from, max: bounds.to } : null;

  return {
    time: {
      from: isoTime(first.time),
      to: isoTime(typeof last?.time === "number" ? Math.max(last.time, first.time) : first.time),
      anchorBarTime: isoTime(first.time),
      fromBarOffset: visible.from - anchor,
      toBarOffset: visible.to - anchor,
    },
    price,
  };
}

export function restoreChartViewport(chart: IChartApi, series: ISeriesApi<"Candlestick">, viewport: ChartViewport) {
  const time = chart.timeScale();
  const { anchorBarTime, fromBarOffset, toBarOffset, from, to } = viewport.time;
  const anchor = time.timeToIndex(chartTime(anchorBarTime), from === to);
  if (anchor !== null) {
    time.setVisibleLogicalRange({ from: anchor + fromBarOffset, to: anchor + toBarOffset });
  } else {
    time.setVisibleRange({ from: chartTime(from), to: chartTime(to) });
  }

  const scale = series.priceScale();
  if (viewport.price) restorePriceRange(scale, { from: viewport.price.min, to: viewport.price.max });
  else scale.setAutoScale(true);
}
