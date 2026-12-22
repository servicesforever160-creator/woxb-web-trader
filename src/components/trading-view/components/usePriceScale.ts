import { useEffect, useEffectEvent, useState, type RefObject } from "react";
import type { IChartApi, ISeriesApi } from "lightweight-charts";
import { lockedRange, priceBarRatio, restorePriceRange, scaleDefaults, type ScaleOptions } from "../utils/priceScale";

type Series = ISeriesApi<"Candlestick">;

function dimensions(chart: IChartApi, series: Series) {
  const { top, bottom } = series.priceScale().options().scaleMargins;
  const height = chart.paneSize().height * (1 - top - bottom);
  const spacing = chart.timeScale().options().barSpacing;
  return { height, spacing };
}

export function usePriceScale(chartRef: RefObject<IChartApi | null>, seriesRef: RefObject<Series | null>,
  container: RefObject<HTMLDivElement | null>, theme: string, options: ScaleOptions, ratio: number | null,
  onOptionsChange: (options: ScaleOptions) => void, onRatioChange: (ratio: number | null) => void, onViewportChange: () => void) {
  const { left, mode, invert, align, top, bottom, seconds } = options;
  const [auto, setAuto] = useState(true);
  const [currentRatio, setCurrentRatio] = useState<number | null>(null);

  function refresh() {
    const chart = chartRef.current;
    const series = seriesRef.current;
    if (!chart || !series) return;
    const scale = series.priceScale();
    setAuto(scale.options().autoScale);
    const range = scale.getVisibleRange();
    const { height, spacing } = dimensions(chart, series);
    setCurrentRatio(range && mode === 0 ? priceBarRatio(range.to - range.from, height, spacing) : null);
  }

  const refreshAfterLayout = useEffectEvent(refresh);

  function fit(enabled = true) {
    onRatioChange(null);
    setAuto(enabled);
    seriesRef.current?.priceScale().setAutoScale(enabled);
    onViewportChange();
  }

  function lock(value: number | null) {
    if (value !== null && (mode !== 0 || !Number.isFinite(value) || value <= 0)) return;
    if (value !== null) {
      setAuto(false);
      seriesRef.current?.priceScale().setAutoScale(false);
    }
    onRatioChange(value);
    onViewportChange();
  }

  function change(patch: Partial<ScaleOptions>) {
    if (patch.mode !== undefined && patch.mode !== mode) fit();
    onOptionsChange({ ...options, ...patch });
    onViewportChange();
  }

  function reset() {
    fit();
    onOptionsChange(scaleDefaults);
  }

  useEffect(() => {
    const chart = chartRef.current;
    const series = seriesRef.current;
    const element = container.current?.closest<HTMLElement>(".chart-plot");
    if (!chart || !series || !element) return;
    const side = left ? "left" : "right";
    const oldScale = series.priceScale();
    const wasAuto = oldScale.options().autoScale;
    const moving = series.options().priceScaleId !== side;
    const manual = moving && !wasAuto && oldScale.options().mode === mode
      ? oldScale.getVisibleRange() : null;
    chart.applyOptions({
      leftPriceScale: { visible: left },
      rightPriceScale: { visible: !left },
      timeScale: { secondsVisible: seconds },
      handleScale: { axisPressedMouseMove: { price: ratio === null }, axisDoubleClickReset: { price: ratio === null } },
    });
    // Move the series, not just the axis markings. Volume keeps its independent scale.
    for (const pane of chart.panes()) {
      for (const item of pane.getSeries()) {
        const id = item.options().priceScaleId;
        if ((id === undefined || id === "left" || id === "right") && id !== side) item.applyOptions({ priceScaleId: side });
      }
    }
    const scale = series.priceScale();
    if (scale.options().mode !== mode) scale.applyOptions({ mode });
    scale.applyOptions({ invertScale: invert, alignLabels: align, scaleMargins: { top: top / 100, bottom: bottom / 100 } });
    if (manual) restorePriceRange(scale, manual);
    else if (moving) scale.setAutoScale(wasAuto);
    const time = chart.timeScale();
    const isCurrent = () => chartRef.current === chart;
    let frame = 0;
    const resize = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const width = scale.width();
        element.style.setProperty("--scale-width", width + "px");
        element.style.setProperty("--scale-left", (left ? width : 0) + "px");
        element.style.setProperty("--main-pane-height", chart.paneSize().height + "px");
        if (!ratio) return refreshAfterLayout();
        const range = scale.getVisibleRange();
        if (!range) return;
        const { height, spacing } = dimensions(chart, series);
        const next = lockedRange((range.from + range.to) / 2, ratio, height, spacing);
        if (next && Math.abs(next.to - range.to) > Math.abs(next.to - next.from) * 1e-7) scale.setVisibleRange(next);
      });
    };
    resize();
    time.subscribeSizeChange(resize);
    if (ratio) time.subscribeVisibleLogicalRangeChange(resize);
    const observer = new ResizeObserver(resize);
    observer.observe(element);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(frame);
      if (!isCurrent()) return;
      time.unsubscribeSizeChange(resize);
      time.unsubscribeVisibleLogicalRangeChange(resize);
    };
  }, [chartRef, seriesRef, container, theme, left, mode, invert, align, top, bottom, seconds, ratio]);

  return { options, change, refresh, fit, auto, ratio, currentRatio, lock, reset };
}

export type PriceScaleControl = ReturnType<typeof usePriceScale>;
