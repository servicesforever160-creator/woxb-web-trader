import type { ChartPriceScale, ChartScaleMode, SelectedChartRange } from "@/src/services/api/chart-settings/chart-settings.types";
import type { ChartNavigation, ChartRange } from "./chartNavigation";
import type { ScaleOptions } from "./priceScale";

const scaleModes: readonly ChartScaleMode[] = ["regular", "logarithmic", "percent", "indexedTo100"];

export function readPriceScale(scale: ChartPriceScale): ScaleOptions {
  return {
    mode: scaleModes.indexOf(scale.mode),
    left: scale.position === "left",
    invert: scale.invert,
    priceOnly: scale.scalePriceChartOnly,
    plus: scale.showPlusButton,
    align: scale.avoidLabelOverlap,
    top: scale.marginsPercent.top,
    bottom: scale.marginsPercent.bottom,
    lastLabel: scale.labels.lastPrice,
    symbolName: scale.labels.symbolName,
    bidAskLabels: scale.labels.bidAsk,
    indicatorLabels: scale.labels.indicatorLastValue,
    extremesLabels: scale.labels.highLow,
    averageLabel: scale.labels.averageClose,
    previousLabel: scale.labels.previousDayClose,
    lastLine: scale.lines.lastPrice,
    bidLine: scale.lines.bid,
    askLine: scale.lines.ask,
    indicatorLines: scale.lines.indicatorLastValue,
    extremesLines: scale.lines.highLow,
    averageLine: scale.lines.averageClose,
    previousLine: scale.lines.previousDayClose,
    weekdays: scale.timeAxis.showDayOfWeek,
    twelveHour: scale.timeAxis.use12HourClock,
    seconds: scale.timeAxis.showSeconds,
  };
}

export function writePriceScale(options: ScaleOptions, countdown: boolean): ChartPriceScale {
  return {
    mode: scaleModes[options.mode],
    position: options.left ? "left" : "right",
    autoFit: true,
    invert: options.invert,
    scalePriceChartOnly: options.priceOnly,
    lockPriceToBarRatio: null,
    showPlusButton: options.plus,
    avoidLabelOverlap: options.align,
    marginsPercent: { top: options.top, bottom: options.bottom },
    labels: {
      symbolName: options.symbolName,
      lastPrice: options.lastLabel,
      bidAsk: options.bidAskLabels,
      indicatorLastValue: options.indicatorLabels,
      highLow: options.extremesLabels,
      averageClose: options.averageLabel,
      previousDayClose: options.previousLabel,
      countdownToBarClose: countdown,
    },
    lines: {
      lastPrice: options.lastLine,
      bid: options.bidLine,
      ask: options.askLine,
      indicatorLastValue: options.indicatorLines,
      highLow: options.extremesLines,
      averageClose: options.averageLine,
      previousDayClose: options.previousLine,
    },
    timeAxis: {
      showDayOfWeek: options.weekdays,
      use12HourClock: options.twelveHour,
      showSeconds: options.seconds,
    },
  };
}

export function selectedChartRange(target: ChartNavigation, preset?: ChartRange): SelectedChartRange {
  if (preset || target.type === "all") return { type: "preset", preset: preset ?? "All" };
  if (target.type === "date") return { type: "date", at: new Date(target.time).toISOString() };
  return { type: "custom", from: new Date(target.from).toISOString(), to: new Date(target.to).toISOString() };
}
