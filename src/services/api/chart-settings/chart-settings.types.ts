export type ChartScaleMode = "regular" | "logarithmic" | "percent" | "indexedTo100";

export type SelectedChartRange =
  | { type: "preset"; preset: string }
  | { type: "custom"; from: string; to: string }
  | { type: "date"; at: string }
  | null;

export interface ChartPriceScale {
  mode: ChartScaleMode;
  position: "left" | "right";
  autoFit: boolean;
  invert: boolean;
  scalePriceChartOnly: boolean;
  lockPriceToBarRatio: number | null;
  showPlusButton: boolean;
  avoidLabelOverlap: boolean;
  reference?: { barTime: string; price: number };
  marginsPercent: { top: number; bottom: number };
  labels: {
    symbolName: boolean;
    lastPrice: boolean;
    bidAsk: boolean;
    indicatorLastValue: boolean;
    highLow: boolean;
    averageClose: boolean;
    previousDayClose: boolean;
    countdownToBarClose: boolean;
  };
  lines: {
    lastPrice: boolean;
    bid: boolean;
    ask: boolean;
    indicatorLastValue: boolean;
    highLow: boolean;
    averageClose: boolean;
    previousDayClose: boolean;
  };
  timeAxis: {
    showDayOfWeek: boolean;
    use12HourClock: boolean;
    showSeconds: boolean;
  };
}

export interface ChartViewport {
  time: {
    from: string;
    to: string;
    anchorBarTime: string;
    fromBarOffset: number;
    toBarOffset: number;
  };
  price: { min: number; max: number } | null;
}

export interface ChartSettingsRecord {
  schemaVersion: 1;
  interval: string;
  chartType: string;
  selectedRange: SelectedChartRange;
  showRangeToolbar: boolean;
  showOhlc: boolean;
  priceSource: "bid" | "ask";
  priceScale: ChartPriceScale;
  viewport: ChartViewport;
}
