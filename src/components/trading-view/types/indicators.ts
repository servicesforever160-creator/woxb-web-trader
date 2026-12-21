import type { ChartCandle } from "./chart";
import type { volumeProfile } from "../utils/projectionData";

export type FairValueGap = {
  from: number;
  to: number;
  low: number;
  high: number;
  bullish: boolean;
};

export type IndicatorPlot = {
  title: string;
  color: string;
  values: number[];
  kind?: "histogram" | "points";
  colors?: string[];
  profile?: ReturnType<typeof volumeProfile>;
  gaps?: FairValueGap[];
};

export type MacdInputs = {
  fast: number;
  slow: number;
  signal: number;
  source: "open" | "high" | "low" | "close";
};

export type IndicatorDefinition = {
  label: string;
  placement: "price" | "pane" | "volume";
  period?: number;
  levels?: number[];
  calculate: (candles: ChartCandle[], period: number, macdInputs?: MacdInputs) => IndicatorPlot[];
};
