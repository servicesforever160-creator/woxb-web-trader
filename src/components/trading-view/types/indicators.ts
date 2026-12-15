import type { ChartCandle } from "./chart";

export type IndicatorPlot = {
  title: string;
  color: string;
  values: number[];
  kind?: "histogram" | "points";
  colors?: string[];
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
