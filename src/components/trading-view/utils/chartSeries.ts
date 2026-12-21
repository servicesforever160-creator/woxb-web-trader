import { BarSeries, LineSeries } from "lightweight-charts";
import type { IChartApi, ISeriesApi } from "lightweight-charts";
import { CANDLE_COLORS, LINE_COLOR } from "../constants/chart";
import type { ChartCandle, ChartSettings } from "../types/chart";
import type { ScaleOptions } from "./priceScale";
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
  const line = chart.addSeries(LineSeries, { priceFormat, color: LINE_COLOR, visible: false });
  const updateIndicators = createIndicatorSeries(chart, priceFormat);
  let previousSettings: ChartSettings | undefined;
  let previousDisplay: ScaleOptions | undefined;

  return (candles: ChartCandle[], settings: ChartSettings, scripts: AppliedIndicator[], display: ScaleOptions, symbol: string) => {
    if (previousSettings !== settings || previousDisplay !== display) {
      const label = {
        title: display.symbolName ? symbol : "",
        priceLineVisible: display.lastLine,
        lastValueVisible: display.lastLabel,
      };
      const showCandles = settings.type === "candles";
      const colors = showCandles ? CANDLE_COLORS : {
        upColor: "transparent",
        downColor: "transparent",
        wickUpColor: "transparent",
        wickDownColor: "transparent",
      };
      // Keep the primary series available to drawing tools in every chart mode.
      primary.applyOptions({ ...colors, ...label, title: showCandles ? label.title : "",
        priceLineVisible: showCandles && display.lastLine, lastValueVisible: showCandles && display.lastLabel });
      bars.applyOptions({ ...label, visible: settings.type === "bars" });
      line.applyOptions({ ...label, visible: settings.type === "line" });
      previousSettings = settings;
      previousDisplay = display;
    }

    if (settings.type === "bars") bars.setData(candles);
    if (settings.type === "line") line.setData(candles.map(({ time, close }) => ({ time, value: close })));

    updateIndicators(candles, settings, scripts, display);
  };
}
