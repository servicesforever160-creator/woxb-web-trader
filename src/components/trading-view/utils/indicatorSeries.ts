import { HistogramSeries, LineSeries, LineStyle } from "lightweight-charts";
import type { AutoscaleInfo, IChartApi, IPaneApi, ISeriesApi, PriceFormat, Time } from "lightweight-charts";
import type { ScaleOptions } from "./priceScale";
import { INDICATORS, type IndicatorId } from "../constants/indicators";
import { dailyIndicators } from "./indicatorHistory";
import { createGapLayer } from "./fairValueGap";
import type { AppliedIndicator } from "@/src/terminal/scripts/ScriptWorkspace";
import type { ChartCandle, ChartSettings } from "../types/chart";
import type { IndicatorDefinition, IndicatorPlot } from "../types/indicators";

type RenderedIndicator = {
  definition: IndicatorDefinition;
  display?: ScaleOptions;
  pane?: IPaneApi<Time>;
  series: ISeriesApi<"Line" | "Histogram">[];
  profile?: IndicatorPlot["profile"];
};

function createPlot(
  chart: IChartApi,
  definition: IndicatorDefinition,
  plot: IndicatorPlot,
  priceFormat: PriceFormat,
  pane?: IPaneApi<Time>,
) {
  const options = {
    title: plot.title,
    color: plot.color,
    priceLineVisible: false,
    lastValueVisible: definition.placement === "pane",
  };

  if (plot.kind === "histogram") {
    const histogramOptions = definition.placement === "volume"
      ? { ...options, priceScaleId: "volume", priceFormat: { type: "volume" } as const }
      : definition === INDICATORS.volume24h
      ? { ...options, title: "", priceFormat: { type: "volume" as const, precision: 2 } }
      : options;
    const series = pane
      ? pane.addSeries(HistogramSeries, histogramOptions)
      : chart.addSeries(HistogramSeries, histogramOptions);

    if (definition.placement === "volume") {
      series.priceScale().applyOptions({ scaleMargins: { top: 0.8, bottom: 0 } });
    } else if (definition === INDICATORS.volume24h) {
      series.priceScale().applyOptions({ scaleMargins: { top: 0.15, bottom: 0.025 } });
    }

    return series;
  }

  const lineOptions = {
    ...options,
    lineWidth: 1 as const,
    crosshairMarkerVisible: false,
    ...(plot.kind === "points" && { lineVisible: false, pointMarkersVisible: true, pointMarkersRadius: 2 }),
    ...(definition.placement === "price" && { priceFormat }),
  };

  return pane ? pane.addSeries(LineSeries, lineOptions) : chart.addSeries(LineSeries, lineOptions);
}

export function createIndicatorSeries(chart: IChartApi, primary: ISeriesApi<"Candlestick">) {
  const priceFormat = primary.options().priceFormat;
  const updateGaps = createGapLayer(chart, primary);
  const active = new Map<string, RenderedIndicator>();

  return (candles: ChartCandle[], settings: ChartSettings, scripts: AppliedIndicator[], display: ScaleOptions,
    hourly: ChartCandle[] = [], volume24h?: IndicatorPlot) => {
    const visible = new Map<string, { definition: IndicatorDefinition; period: number }>();
    for (const id of settings.indicators) {
      // useScaleLines updates the visible average on pan and zoom as well as ticks.
      if (id === "visibleAverage" || settings.hiddenIndicators?.includes(id)) continue;
      const definition = INDICATORS[id];
      visible.set(id, { definition, period: settings.indicatorPeriods?.[id] ?? definition.period ?? 0 });
    }
    for (const { id, hidden, definition } of scripts) {
      if (!hidden) visible.set("script-" + id, { definition, period: 0 });
    }
    for (const [id, { pane, series, definition }] of active) {
      if (visible.get(id)?.definition === definition) continue;

      series.forEach((item) => chart.removeSeries(item));
      if (pane && pane.paneIndex() > 0) chart.removePane(pane.paneIndex());
      active.delete(id);
    }

    let gaps: IndicatorPlot["gaps"];
    for (const [id, { definition, period }] of visible) {
      const input = dailyIndicators.has(id as IndicatorId) && candles.length && hourly.length
        ? [...hourly.filter(b => b.time < candles[0].time), ...candles] : candles;
      const offset = input.length - candles.length;
      const plots = id === "volume24h" && volume24h ? [volume24h]
        : definition.calculate(input, period, id === "macd" ? settings.macdInputs : undefined);
      // Zones share the candle coordinates and must not create lines or extra price labels.
      if (plots[0]?.gaps) {
        gaps = plots[0].gaps;
        continue;
      }
      let indicator = active.get(id);

      if (!indicator) {
        const pane = definition.placement === "pane" ? chart.addPane(true) : undefined;
        pane?.setStretchFactor(id === "volume24h" ? primary.getPane().getStretchFactor() * 0.8 : 0.32);
        const series = plots.map((plot) => createPlot(chart, definition, plot, priceFormat, pane));
        const firstSeries = series[0];

        for (const level of definition.levels ?? []) {
          firstSeries.createPriceLine({
            price: level,
            color: "#787b86",
            lineStyle: LineStyle.Dashed,
            lineWidth: 1,
            axisLabelVisible: false,
          });
        }

        indicator = { pane, series, definition };
        if ("profile" in plots[0]) {
          const state = indicator;
          firstSeries.attachPrimitive({
            paneViews: () => [{
              // Keep the profile visible where drawings cover the grid.
              zOrder: () => "normal",
              renderer: () => ({
                draw() {},
                drawBackground(target) {
                  const data = state.profile;
                  if (!data) return;
                  target.useMediaCoordinateSpace(({ context, mediaSize }) => {
                    const unit = Math.min(180, mediaSize.width * 0.22) / data.max;
                    data.bins.forEach(({ low, up, down }, i) => {
                      const y = firstSeries.priceToCoordinate(low);
                      const end = firstSeries.priceToCoordinate(low + data.size);
                      if (y === null || end === null) return;
                      const height = Math.max(1, Math.abs(end - y) - 1);
                      const start = mediaSize.width - (up + down) * unit;
                      context.globalAlpha = i >= data.lo && i <= data.hi ? 0.42 : 0.18;
                      context.fillStyle = "#2962ff";
                      context.fillRect(start, Math.min(y, end), up * unit, height);
                      context.fillStyle = "#f59e0b";
                      context.fillRect(start + up * unit, Math.min(y, end), down * unit, height);
                    });
                  });
                },
              }),
            }],
          });
        }
        active.set(id, indicator);
      }

      indicator.profile = plots[0]?.profile;
      if (indicator.display !== display) {
        indicator.display = display;
        indicator.series.forEach((series, index) => series.applyOptions({
          title: display.indicatorLabels && id !== "volume24h" ? plots[index].title : "",
          lastValueVisible: display.indicatorLabels,
          priceLineVisible: display.indicatorLines,
          autoscaleInfoProvider: (original: () => AutoscaleInfo | null) => display.priceOnly && definition.placement === "price" ? null : original(),
        }));
      }
      plots.forEach(({ values, colors }, index) => {
        indicator.series[index].setData(candles.map(({ time }, barIndex) => {
          const value = values[barIndex + offset];
          if (!Number.isFinite(value)) return { time };

          const color = colors?.[barIndex + offset];
          return color ? { time, value, color } : { time, value };
        }));
      });
    }
    updateGaps(gaps ?? []);
    return {
      volumePane: active.get("volume24h")?.pane,
      // Keep references to the displayed plots, so snapping uses the latest calculated values.
      pricePlots: Array.from(active.values()).flatMap(item =>
        item.definition.placement === "price" && !item.profile ? item.series : []),
    };
  };
}
