import { BarSeries, LineSeries } from "lightweight-charts";
import type { IChartApi, ISeriesApi } from "lightweight-charts";
import { CANDLE_COLORS } from "../constants/chart";
import type { ChartCandle, ChartSettings } from "../types/chart";
import { createIndicatorSeries } from "./indicatorSeries";
import type { AppliedIndicator } from "@/src/terminal/scripts/ScriptWorkspace";

export function createChartSeries(chart: IChartApi, primary: ISeriesApi<"Candlestick">) {
  const priceFormat = primary.options().priceFormat;
  const bars = chart.addSeries(BarSeries, {
    priceFormat,
    upColor: CANDLE_COLORS.upColor,
    downColor: CANDLE_COLORS.downColor,
    visible: false,
  });
  const line = chart.addSeries(LineSeries, { priceFormat, color: "#2962ff", visible: false });
  const updateIndicators = createIndicatorSeries(chart, priceFormat);
  let previousSettings: ChartSettings | undefined;

  return (candles: ChartCandle[], settings: ChartSettings, scripts: AppliedIndicator[]) => {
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
      previousSettings = settings;
    }

    if (settings.type === "bars") bars.setData(candles);
    if (settings.type === "line") line.setData(candles.map(({ time, close }) => ({ time, value: close })));

    updateIndicators(candles, settings, scripts);
  };
}
