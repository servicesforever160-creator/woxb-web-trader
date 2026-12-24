import { AreaSeries, BarSeries, BaselineSeries, LineSeries, LineType } from "lightweight-charts";
import type { IChartApi, ISeriesApi } from "lightweight-charts";
import { CANDLE_COLORS, LINE_COLOR } from "../constants/chart";
import type { ChartCandle, ChartSettings } from "../types/chart";
import type { IndicatorPlot } from "../types/indicators";
import type { ScaleOptions } from "./priceScale";
import { createIndicatorSeries } from "./indicatorSeries";
import { createPriceStyleLayer } from "./priceStyleLayer";
import { priceChartType } from "./pricePatterns";
import type { AppliedIndicator } from "@/src/terminal/scripts/ScriptWorkspace";

function sameBar(a: ChartCandle, b: ChartCandle) {
  return a === b || (a.time === b.time && a.open === b.open && a.high === b.high
    && a.low === b.low && a.close === b.close && a.volume === b.volume);
}

function canUpdateLast(previous: ChartCandle[], next: ChartCandle[]) {
  if (!previous.length) return false;
  const append = next.length === previous.length + 1;
  if (!append && (next.length !== previous.length || previous.at(-1)?.time !== next.at(-1)?.time)) return false;

  // A history correction or prepend must still replace the full series.
  for (let i = 0; i < next.length - 1; i++) {
    if (!sameBar(previous[i], next[i])) return false;
  }
  return true;
}

export function createChartSeries(chart: IChartApi, primary: ISeriesApi<"Candlestick">) {
  const priceFormat = primary.options().priceFormat;
  const bars = chart.addSeries(BarSeries, {
    priceFormat,
    upColor: CANDLE_COLORS.upColor,
    downColor: CANDLE_COLORS.downColor,
    visible: false,
  });
  const line = chart.addSeries(LineSeries, { priceFormat, color: LINE_COLOR, visible: false });
  const area = chart.addSeries(AreaSeries, {
    priceFormat, visible: false, lineColor: LINE_COLOR, topColor: "#2962ff66", bottomColor: "#2962ff05",
  });
  const baseline = chart.addSeries(BaselineSeries, {
    priceFormat, visible: false, topLineColor: CANDLE_COLORS.upColor, bottomLineColor: CANDLE_COLORS.downColor,
    topFillColor1: `${CANDLE_COLORS.upColor}50`, topFillColor2: `${CANDLE_COLORS.upColor}07`,
    bottomFillColor1: "#ef484807", bottomFillColor2: "#ef484850",
  });
  const updateStyle = createPriceStyleLayer(chart, primary);
  const updateIndicators = createIndicatorSeries(chart, primary);
  let previousSettings: ChartSettings | undefined;
  let previousCandles: ChartCandle[] = [];
  let previousDisplay: ScaleOptions | undefined;
  let previousColor = "";
  let basePrice: number | undefined;

  return (candles: ChartCandle[], settings: ChartSettings, scripts: AppliedIndicator[], display: ScaleOptions,
    symbol: string, hourly?: ChartCandle[], volume24h?: IndicatorPlot) => {
    const { type } = settings;
    const showBars = type === "bars" || type === "hlcBars";
    const showLine = type === "line" || type === "markers" || type === "step";
    const custom = !showLine && !showBars && type !== "area" && type !== "baseline" && type !== "candles";
    const latest = candles.at(-1);
    const priceBased = priceChartType(type);
    const incremental = latest && !priceBased && previousSettings?.type === type && canUpdateLast(previousCandles, candles);
    const changed = !incremental || !sameBar(previousCandles[previousCandles.length - 1], latest);
    if (incremental) {
      if (changed) primary.update(latest);
    } else {
      primary.setData(candles);
    }
    previousCandles = candles;

    const up = type === "pointFigure" ? Number(latest?.customValues?.pnfStep) > 0
      : latest?.customValues?.kagiUp ?? (latest && latest.close >= latest.open);
    const priceLineColor = custom && latest
      ? (up ? CANDLE_COLORS.upColor : CANDLE_COLORS.downColor) : "";
    if (previousSettings !== settings || previousDisplay !== display || previousColor !== priceLineColor) {
      const label = {
        title: display.symbolName ? symbol : "",
        priceLineVisible: display.lastLine,
        lastValueVisible: display.lastLabel,
      };
      const colors = type === "candles" ? CANDLE_COLORS : {
        upColor: "transparent",
        downColor: "transparent",
        wickUpColor: "transparent",
        wickDownColor: "transparent",
      };
      // Hidden series would leave empty time slots between consecutive price-based bars.
      if (priceBased && previousSettings?.type !== type) {
        for (const item of [bars, line, area, baseline]) item.setData([]);
      }
      const primaryLabel = type === "candles" || custom;
      primary.applyOptions({
        ...colors, priceLineColor,
        title: priceBased ? { renko: "Renko", lineBreak: "Line Break", kagi: "Kagi", pointFigure: "PnF" }[priceBased]
          : primaryLabel ? label.title : "",
        priceLineVisible: !priceBased && primaryLabel && display.lastLine,
        lastValueVisible: primaryLabel && display.lastLabel,
      });
      bars.applyOptions({ ...label, visible: showBars, openVisible: type === "bars" });
      line.applyOptions({ ...label, visible: showLine, pointMarkersVisible: type === "markers",
        pointMarkersRadius: 3, lineType: type === "step" ? LineType.WithSteps : LineType.Simple });
      area.applyOptions({ ...label, visible: type === "area" });
      baseline.applyOptions({ ...label, visible: type === "baseline" });
      if (type !== "baseline") basePrice = undefined;
      previousColor = priceLineColor;
      previousSettings = settings;
      previousDisplay = display;
    }

    if (showBars && changed) {
      if (incremental) bars.update(latest);
      else bars.setData(candles);
    }
    if (changed && (showLine || type === "area" || type === "baseline")) {
      if (type === "baseline" && basePrice === undefined && candles.length) {
        const recent = candles.slice(-100);
        basePrice = (Math.max(...recent.map(c => c.high)) + Math.min(...recent.map(c => c.low))) / 2;
        baseline.applyOptions({ baseValue: { type: "price", price: basePrice } });
      }
      const curve = showLine ? line : type === "area" ? area : baseline;
      if (incremental) curve.update({ time: latest.time, value: latest.close });
      else curve.setData(candles.map(({ time, close }) => ({ time, value: close })));
    }
    updateStyle(candles, custom ? type : undefined);

    return updateIndicators(candles, settings, scripts, display, hourly, volume24h);
  };
}
