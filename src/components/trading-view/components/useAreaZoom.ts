import { useCallback, useEffect, useRef, useState, type PointerEvent, type RefObject } from "react";
import { PriceScaleMode, type IChartApi, type ISeriesApi } from "lightweight-charts";
import type { ChartViewport } from "@/src/services/api/chart-settings/chart-settings.types";
import { readChartViewport, restoreChartViewport } from "../utils/chartViewport";
import { restorePriceRange } from "../utils/priceScale";

type Drag = { x: number; y: number; pointerId: number; target: Element };

export function useAreaZoom(
  chartRef: RefObject<IChartApi | null>,
  seriesRef: RefObject<ISeriesApi<"Candlestick"> | null>,
  scope: string,
  onChange: () => void,
) {
  const [active, setActive] = useState<"Zoom In" | "Zoom Out" | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const [history, setHistory] = useState<ChartViewport[]>([]);
  const [lastScope, setLastScope] = useState(scope);
  const normalBars = useRef(0);
  const [timeZoomed, setTimeZoomed] = useState(false);
  const canZoomOut = history.length > 0 || timeZoomed;

  if (lastScope !== scope) {
    setLastScope(scope);
    setHistory([]);
    setActive(null);
  } else if (active === "Zoom Out" && !canZoomOut) {
    setActive(null);
  }

  // Compare the bar count, so panning and loading older candles don't count as zooming.
  const setNormalRange = useCallback((range: { from: number; to: number }) => {
    normalBars.current = range.to - range.from + 1;
  }, []);
  const trackRange = useCallback((range: { from: number; to: number } | null) => {
    setTimeZoomed(!!range && range.to - range.from + 1 < normalBars.current - 0.001);
  }, []);

  function clearDrag() {
    const start = drag.current;
    drag.current = null;
    if (box.current) box.current.hidden = true;
    if (start?.target.hasPointerCapture(start.pointerId)) start.target.releasePointerCapture(start.pointerId);
  }

  useEffect(() => {
    if (active) return clearDrag;
  }, [active]);

  function zoomOut(anchor: number) {
    const chart = chartRef.current;
    const series = seriesRef.current;
    if (!chart || !series) return;
    const previous = history.at(-1);
    if (previous) {
      setHistory(history.slice(0, -1));
      restoreChartViewport(chart, series, previous);
    } else {
      const time = chart.timeScale();
      const range = time.getVisibleLogicalRange();
      if (!range) return;
      // With no saved view, widen the time range around the clicked candle.
      const bars = range.to - range.from + 1;
      const extra = Math.min(bars / 2, normalBars.current - bars);
      if (extra <= 0) return;
      time.setVisibleLogicalRange({ from: range.from - extra * anchor, to: range.to + extra * (1 - anchor) });
    }
    onChange();
  }

  function handlePointer(event: PointerEvent<HTMLDivElement>) {
    const chart = chartRef.current;
    const series = seriesRef.current;
    if (!chart || !series || !event.isPrimary) return;
    const start = drag.current;
    if (start && start.pointerId !== event.pointerId) return;
    if (event.type === "pointercancel" || event.type === "lostpointercapture") {
      if (start) {
        clearDrag();
        setActive(null);
      }
      return;
    }
    if (!start && (event.type !== "pointerdown" || event.button !== 0)) return;

    const bounds = event.currentTarget.getBoundingClientRect();
    const offset = chart.priceScale("left").width();
    const { width, height } = chart.paneSize();
    const x = event.clientX - bounds.left - offset;
    const y = event.clientY - bounds.top;
    if (!start) {
      if (x < 0 || x >= width || y < 0 || y >= height) return;
      if (event.pointerType === "touch") event.preventDefault();
      // Keep the chart canvas as the pointer target for native crosshair labels.
      const target = event.target as Element;
      target.setPointerCapture(event.pointerId);
      drag.current = { x, y, pointerId: event.pointerId, target };
      return;
    }

    const endX = Math.max(0, Math.min(width, x));
    const endY = Math.max(0, Math.min(height, y));
    if (active === "Zoom Out") {
      if (event.type === "pointerup") {
        clearDrag();
        setActive(null);
        if (x >= 0 && x < width && y >= 0 && y < height) zoomOut(x / width);
      }
      return;
    }
    const left = Math.min(start.x, endX);
    const top = Math.min(start.y, endY);
    const w = Math.abs(endX - start.x);
    const h = Math.abs(endY - start.y);
    if (event.type === "pointermove" && box.current) {
      box.current.hidden = false;
      Object.assign(box.current.style, {
        left: (offset + left) + "px", top: top + "px", width: w + "px", height: h + "px",
      });
    }
    if (event.type !== "pointerup") return;
    clearDrag();
    if (w < 5 || h < 5) return;
    setActive(null);

    const time = chart.timeScale();
    const range = time.getVisibleLogicalRange();
    const previous = readChartViewport(chart, series);
    if (!range || !previous || !width || !height) return;
    setHistory(current => [...current.slice(-49), previous]);

    // Logical ranges include both endpoints. Keep fractional bars at the edges.
    const perPixel = (range.to - range.from + 1) / width;
    const center = range.from - 0.5 + (left + w / 2) * perPixel;
    const radius = (Math.max(2, w * perPixel) - 1) / 2;
    const scale = series.priceScale();
    const { mode, scaleMargins } = scale.options();
    // The scale's range covers the inner pane, excluding its configured margins.
    // Percent and indexed axes recalculate their base from the first visible bar.
    if (mode === PriceScaleMode.Normal || mode === PriceScaleMode.Logarithmic) {
      const a = series.coordinateToPrice(top + h * scaleMargins.top);
      const b = series.coordinateToPrice(top + h * (1 - scaleMargins.bottom));
      if (a !== null && b !== null && Number.isFinite(a) && Number.isFinite(b) && a !== b) {
        restorePriceRange(scale, { from: Math.min(a, b), to: Math.max(a, b) });
      }
    }
    time.setVisibleLogicalRange({ from: center - radius, to: center + radius });
    onChange();
  }

  function reset() {
    setHistory([]);
    setTimeZoomed(false);
    setActive(null);
  }

  return { active, setActive, box, handlePointer, reset, canZoomOut, setNormalRange, trackRange };
}
