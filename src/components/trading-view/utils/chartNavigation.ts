export const CHART_RANGES = ["1D", "5D", "1M", "3M", "6M", "YTD", "1Y", "5Y", "All"] as const;

export type ChartRange = typeof CHART_RANGES[number];

export type ChartNavigation =
  | { type: "date"; time: number }
  | { type: "range"; from: number; to: number }
  | { type: "all" };

export function getChartRange(preset: ChartRange, latest: number): ChartNavigation {
  if (preset === "All") return { type: "all" };

  const start = new Date(latest);

  if (preset === "YTD") {
    start.setUTCMonth(0, 1);
    start.setUTCHours(0, 0, 0, 0);
  } else if (preset === "1D" || preset === "5D") {
    start.setUTCDate(start.getUTCDate() - Number(preset[0]));
  } else {
    const day = start.getUTCDate();
    const months = preset.endsWith("Y") ? Number(preset[0]) * 12 : Number(preset[0]);
    start.setUTCMonth(start.getUTCMonth() - months, 1);
    const endOfMonth = new Date(start);
    endOfMonth.setUTCMonth(endOfMonth.getUTCMonth() + 1, 0);
    start.setUTCDate(Math.min(day, endOfMonth.getUTCDate()));
  }

  return { type: "range", from: start.getTime(), to: latest };
}
