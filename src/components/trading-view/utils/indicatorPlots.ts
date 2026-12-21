import type { ChartCandle } from "../types/chart";
import type { IndicatorDefinition, IndicatorPlot } from "../types/indicators";
import { closePrices } from "./indicatorStudies";

export const BLUE = "#2962ff";
export const ORANGE = "#ff9800";
export const PURPLE = "#9c27b0";
export const GREEN = "#089981";
export const RED = "#f23645";

export function line(title: string, values: number[], color = BLUE): IndicatorPlot {
  return { title, values, color };
}

export function histogram(title: string, values: number[]): IndicatorPlot {
  return {
    title,
    values,
    kind: "histogram",
    color: GREEN,
    colors: values.map((value) => value >= 0 ? GREEN : RED),
  };
}

export function study(
  label: string,
  placement: IndicatorDefinition["placement"],
  calculate: IndicatorDefinition["calculate"],
  period?: number,
  levels?: number[],
): IndicatorDefinition {
  return { label, placement, calculate, period, levels };
}

export function priceAverage(
  label: string,
  period: number,
  average: (values: number[], period: number) => number[],
  color = BLUE,
) {
  return study(label, "price", (candles, length) =>
    [line(label, average(closePrices(candles), length), color)], period);
}

export function oscillator(
  label: string,
  calculate: (candles: ChartCandle[], period: number) => number[],
  period?: number,
  levels?: number[],
) {
  return study(label, "pane", (candles, length) =>
    [line(label, calculate(candles, length), PURPLE)], period, levels);
}

export function bandPlots(upper: number[], basis: number[], lower: number[]) {
  return [line("Upper", upper), line("Basis", basis, ORANGE), line("Lower", lower)];
}

export function dots(title: string, values: number[], color = BLUE): IndicatorPlot {
  return { ...line(title, values, color), kind: "points" };
}
