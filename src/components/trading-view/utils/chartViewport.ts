import { MismatchDirection, type IChartApi, type ISeriesApi, type UTCTimestamp } from "lightweight-charts";
import type { ChartViewport } from "@/src/services/api/chart-settings/chart-settings.types";
import { restorePriceRange } from "./priceScale";

export function createTimeScroll(chart: IChartApi) {
  const scale = chart.timeScale();
  const { minBarSpacing, maxBarSpacing } = scale.options();
  let frame = 0;
  let lastFrame: number | undefined;
  let anchor = 0;
  let zoom = 0;
  let pan = 0;

  function stop() {
    cancelAnimationFrame(frame);
    frame = 0;
    zoom = 0;
    pan = 0;
  }

  function animate(now?: number) {
    frame = 0;
    if (!zoom && !pan) return;
    const range = scale.getVisibleLogicalRange();
    const width = scale.width();
    if (!range || !width) return stop();

    // The first frame timestamp can predate the wheel event. Measure only between paints.
    const elapsed = now === undefined || lastFrame === undefined ? 8 : now - lastFrame;
    lastFrame = now;
    const remainingZoom = zoom * Math.exp(-elapsed / 28);
    const remainingPan = pan * Math.exp(-elapsed / 16);
    // Finish subpixel motion in this paint instead of extending the scroll tail.
    const nextZoom = Math.abs(remainingZoom) * width < 0.45 ? 0 : remainingZoom;
    const nextPan = Math.abs(remainingPan) < 0.45 ? 0 : remainingPan;
    const bars = range.to - range.from + 1;
    const spacing = width / bars * Math.exp(zoom - nextZoom);
    const clamped = Math.max(minBarSpacing, Math.min(maxBarSpacing || width / 2, spacing));
    const nextBars = width / clamped;
    // Keep the fractional candle under the pointer fixed, even at the zoom limits.
    const from = range.from + (bars - nextBars) * anchor + (pan - nextPan) / clamped;
    zoom = clamped === spacing ? nextZoom : 0;
    pan = nextPan;
    const moved = from !== range.from || nextBars !== bars;
    if (moved) {
      scale.setVisibleLogicalRange({ from, to: from + nextBars - 1 });
    }
    // The range is applied on paint. Queue even tiny trackpad deltas until then.
    if (moved || zoom || pan) frame = requestAnimationFrame(animate);
  }

  function scroll(x: number, deltaX: number, deltaY: number) {
    // Match Lightweight Charts' 10% wheel step and horizontal scroll distance.
    const step = Math.log1p(-Math.max(-100, Math.min(100, deltaY)) / 1000);
    if (step) {
      anchor = Math.min(1, (x + 1) / scale.width());
      if (zoom * step < 0) zoom = 0;
      zoom += step;
    }
    if (pan * deltaX < 0) pan = 0;
    pan += deltaX * 0.8;
    if (frame) return;
    // The chart paints range changes on its next frame. Start moving immediately.
    animate();
  }

  return { scroll, stop };
}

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
