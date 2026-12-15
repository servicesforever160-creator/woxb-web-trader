import { HistogramSeries, LineSeries, LineStyle } from "lightweight-charts";
import type { IChartApi, IPaneApi, ISeriesApi, PriceFormat, Time } from "lightweight-charts";
import { INDICATORS } from "../constants/indicators";
import type { IndicatorId } from "../constants/indicators";
import type { ChartCandle, ChartSettings } from "../types/chart";
import type { IndicatorDefinition, IndicatorPlot } from "../types/indicators";

type RenderedIndicator = {
  pane?: IPaneApi<Time>;
  series: ISeriesApi<"Line" | "Histogram">[];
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
      : options;
    const series = pane
      ? pane.addSeries(HistogramSeries, histogramOptions)
      : chart.addSeries(HistogramSeries, histogramOptions);

    if (definition.placement === "volume") {
      series.priceScale().applyOptions({ scaleMargins: { top: 0.8, bottom: 0 } });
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

export function createIndicatorSeries(chart: IChartApi, priceFormat: PriceFormat) {
  const active = new Map<IndicatorId, RenderedIndicator>();

  return (candles: ChartCandle[], settings: ChartSettings) => {
    for (const [id, { pane, series }] of active) {
      if (settings.indicators.includes(id) && !settings.hiddenIndicators?.includes(id)) continue;

      series.forEach((item) => chart.removeSeries(item));
      if (pane && pane.paneIndex() > 0) chart.removePane(pane.paneIndex());
      active.delete(id);
    }

    for (const id of settings.indicators) {
      if (settings.hiddenIndicators?.includes(id)) continue;

      const definition = INDICATORS[id];
      const period = settings.indicatorPeriods?.[id] ?? definition.period ?? 0;
      const plots = definition.calculate(candles, period, id === "macd" ? settings.macdInputs : undefined);
      let indicator = active.get(id);

      if (!indicator) {
        const pane = definition.placement === "pane" ? chart.addPane(true) : undefined;
        pane?.setStretchFactor(0.32);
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

        indicator = { pane, series };
        active.set(id, indicator);
      }

      plots.forEach(({ values, colors }, index) => {
        indicator.series[index].setData(candles.map(({ time }, barIndex) => {
          const value = values[barIndex];
          if (!Number.isFinite(value)) return { time };

          const color = colors?.[barIndex];
          return color ? { time, value, color } : { time, value };
        }));
      });
    }
  };
}
