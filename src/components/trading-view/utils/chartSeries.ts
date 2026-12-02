import { BarSeries, LineSeries } from "lightweight-charts";
import type { IChartApi, ISeriesApi } from "lightweight-charts";
import { CANDLE_COLORS } from "../constants/chart";
import type { ChartCandle, ChartSettings } from "../types/chart";
import { sma } from "./indicatorMath";
import { closePrices } from "./indicatorStudies";
import { createIndicatorSeries } from "./indicatorSeries";

export function createChartSeries(chart: IChartApi, primary: ISeriesApi<"Candlestick">) {
  const priceFormat = primary.options().priceFormat;
  const bars = chart.addSeries(BarSeries, {
    priceFormat,
    upColor: CANDLE_COLORS.upColor,
    downColor: CANDLE_COLORS.downColor,
    visible: false,
  });
  const line = chart.addSeries(LineSeries, { priceFormat, color: "#2962ff", visible: false });
  const overlay = { priceLineVisible: false, lastValueVisible: false, visible: false } as const;
  const custom = chart.addSeries(LineSeries, { ...overlay, color: "#9c27b0", lineWidth: 1 });
  const updateIndicators = createIndicatorSeries(chart, priceFormat);
  let previousSettings: ChartSettings | undefined;

  return (candles: ChartCandle[], settings: ChartSettings) => {
    if (previousSettings !== settings) {
      const showCandles = settings.type === "candles";
      const colors = showCandles ? CANDLE_COLORS : {
        upColor: "transparent",
        downColor: "transparent",
        wickUpColor: "transparent",
        wickDownColor: "transparent",
      };
      // Keep the primary series available to drawing tools in every chart mode.
      primary.applyOptions({ ...colors, priceLineVisible: showCandles, lastValueVisible: showCandles });
      bars.applyOptions({ visible: settings.type === "bars" });
      line.applyOptions({ visible: settings.type === "line" });
      custom.applyOptions({ visible: settings.customPeriod !== null });
      previousSettings = settings;
    }

    if (settings.type === "bars") bars.setData(candles);
    if (settings.type === "line") line.setData(candles.map(({ time, close }) => ({ time, value: close })));
    if (settings.customPeriod !== null) {
      const values = sma(closePrices(candles), settings.customPeriod);
      custom.setData(candles.map(({ time }, index) =>
        Number.isFinite(values[index]) ? { time, value: values[index] } : { time },
      ));
    }

    updateIndicators(candles, settings);
  };
}
