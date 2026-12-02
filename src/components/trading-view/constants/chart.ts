import type { ChartSettings } from "../types/chart";

export const TIMEFRAMES = {
  "1min": { label: "1m", seconds: 60 },
  "5min": { label: "5m", seconds: 300 },
  "15min": { label: "15m", seconds: 900 },
  "30min": { label: "30m", seconds: 1800 },
  "1h": { label: "1h", seconds: 3600 },
};

export const CHART_TYPES = {
  candles: "Candlesticks",
  bars: "OHLC bars",
  line: "Line",
} as const;

export const DEFAULT_CHART_SETTINGS: ChartSettings = {
  type: "candles",
  indicators: [],
  customPeriod: null,
};

export const CANDLE_COLORS = {
  upColor: "#089981",
  downColor: "#f23645",
  borderVisible: false,
  wickUpColor: "#089981",
  wickDownColor: "#f23645",
};
