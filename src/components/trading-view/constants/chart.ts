import type { ChartSettings } from "../types/chart";

export const TIMEFRAMES = {
  "1min": { label: "1m", seconds: 60 },
  "5min": { label: "5m", seconds: 300 },
  "15min": { label: "15m", seconds: 900 },
  "30min": { label: "30m", seconds: 1800 },
  "1h": { label: "1h", seconds: 3600 },
};

export const CHART_TYPES = {
  bars: "Bars",
  candles: "Candles",
  hollow: "Hollow candles",
  volume: "Volume candles",
  hlcBars: "HLC bars",
  line: "Line",
  markers: "Line with markers",
  step: "Step line",
  area: "Area",
  hlcArea: "HLC area",
  baseline: "Baseline",
  columns: "Columns",
  highLow: "High-low",
  heikinAshi: "Heikin Ashi",
  renko: "Renko",
  lineBreak: "Line break",
  kagi: "Kagi",
  pointFigure: "Point & figure",
} as const;

export const DEFAULT_CHART_SETTINGS: ChartSettings = {
  type: "candles",
  indicators: [],
};

export const LINE_COLOR = "#2962ff";

const BULLISH_COLOR = "#089981";

export const CANDLE_COLORS = {
  upColor: BULLISH_COLOR,
  downColor: "#ef4848",
  borderVisible: false,
  wickUpColor: BULLISH_COLOR,
  wickDownColor: "#ef4848",
};
