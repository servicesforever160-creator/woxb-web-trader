import { useEffect, type RefObject } from "react";
import { LineStyle, type IChartApi, type ISeriesApi } from "lightweight-charts";
import type { ChartCandle } from "../types/chart";
import { previousDayClose, visiblePrices, type ScaleOptions } from "../utils/priceScale";

type Series = ISeriesApi<"Candlestick">;

export function useScaleLines(chartRef: RefObject<IChartApi | null>, seriesRef: RefObject<Series | null>,
  options: ScaleOptions, candles: ChartCandle[], bid: number | undefined, ask: number | undefined, askSource: boolean, theme: string,
  showMarketBid: boolean, marketCandles: ChartCandle[]) {
  const { extremesLines, extremesLabels, averageLine, averageLabel, previousLine, previousLabel, bidAskLines, bidAskLabels } = options;
  const previous = previousLine || previousLabel ? previousDayClose(marketCandles) : undefined;
  const bidLine = bidAskLines || (showMarketBid && options.lastLine);
  const bidLabel = bidAskLabels || (showMarketBid && options.lastLabel);

  useEffect(() => {
    const series = seriesRef.current;
    if (!series) return;
    const isCurrent = () => seriesRef.current === series;
    const lines = [
      { price: bid, title: "Bid", color: "#e74556", showLine: bidLine, label: bidLabel },
      { price: ask, title: "Ask", color: "#0789f9", showLine: bidAskLines || askSource, label: bidAskLabels || askSource },
      { price: previous, title: "Prev", color: "#7c76ac", showLine: previousLine, label: previousLabel },
    ].flatMap(({ price, color, title, showLine, label }) => {
      if (!price || !Number.isFinite(price) || (!showLine && !label)) return [];
      return [series.createPriceLine({ price, title: label ? title : "", color, lineWidth: 1, lineVisible: showLine,
        axisLabelVisible: label, lineStyle: LineStyle.Dashed })];
    });
    return () => {
      if (isCurrent()) lines.forEach(line => series.removePriceLine(line));
    };
  }, [seriesRef, previous, previousLine, previousLabel, bidAskLines, bidAskLabels, bidLine, bidLabel, bid, ask, askSource, theme]);

  useEffect(() => {
    const chart = chartRef.current;
    const series = seriesRef.current;
    if (!chart || !series || !(extremesLines || extremesLabels || averageLine || averageLabel)) return;
    const time = chart.timeScale();
    const isCurrent = () => chartRef.current === chart;
    const lines = [
      { key: "high", title: "High", color: "#159777", showLine: extremesLines, label: extremesLabels },
      { key: "low", title: "Low", color: "#db4556", showLine: extremesLines, label: extremesLabels },
      { key: "average", title: "Avg", color: "#9263c6", showLine: averageLine, label: averageLabel },
    ] as const;
    const levels = lines.filter(item => item.showLine || item.label).map(item => ({
      ...item, line: series.createPriceLine({ price: 0, color: item.color, lineWidth: 1, lineStyle: LineStyle.Dotted,
        lineVisible: false, axisLabelVisible: false }),
    }));
    const update = () => {
      const range = time.getVisibleLogicalRange();
      const prices = range && visiblePrices(candles, range.from, range.to);
      levels.forEach(({ key, title, line, showLine, label }) => line.applyOptions({
        price: prices?.[key] ?? 0, title: prices && label ? title : "",
        lineVisible: !!prices && showLine, axisLabelVisible: !!prices && label,
      }));
    };
    time.subscribeVisibleLogicalRangeChange(update);
    update();
    return () => {
      if (!isCurrent()) return;
      time.unsubscribeVisibleLogicalRangeChange(update);
      levels.forEach(({ line }) => series.removePriceLine(line));
    };
  }, [chartRef, seriesRef, theme, candles, extremesLines, extremesLabels, averageLine, averageLabel]);
}
