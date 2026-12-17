import type { IChartApi, ISeriesApi } from "lightweight-charts";
import type { DrawingPoint } from "../types/chartDrawings";

// Center both variables before fitting so tiny price differences survive on high-priced symbols.
export function fitRegression(closes: number[]) {
  const n = closes.length;
  if (n < 2) return null;
  const center = (n - 1) / 2;
  const mean = closes[0] + closes.reduce((total, value) => total + (value - closes[0]), 0) / n;
  let xx = 0;
  let xy = 0;
  let yy = 0;
  for (let i = 0; i < n; i++) {
    const x = i - center;
    const y = closes[i] - mean;
    xx += x * x;
    xy += x * y;
    yy += y * y;
  }
  const slope = xy / xx;
  const residuals = closes.reduce((total, price, i) =>
    total + (price - mean - slope * (i - center)) ** 2, 0);
  return {
    start: mean - slope * center,
    end: mean + slope * center,
    deviation: Math.sqrt(residuals / n),
    correlation: yy ? Math.min(1, Math.max(-1, xy / Math.sqrt(xx * yy))) : null,
  };
}

export function createRegressionCache(chart: IChartApi, series: ISeriesApi<"Candlestick">) {
  let cache = new WeakMap<DrawingPoint[], ReturnType<typeof fitRegression>>();
  const invalidate = () => { cache = new WeakMap(); };
  return {
    attach: () => series.subscribeDataChanged(invalidate),
    detach: () => series.unsubscribeDataChanged(invalidate),
    get(points: DrawingPoint[]) {
      if (cache.has(points)) return cache.get(points);
      const scale = chart.timeScale();
      const [first, last] = points.map(point => scale.timeToIndex(point.time));
      if (first === null || last === null || first === last) return null;
      const closes: number[] = [];
      for (let i = Math.min(first, last); i <= Math.max(first, last); i++) {
        const bar = series.dataByIndex(i);
        if (!bar || !("close" in bar)) return null;
        closes.push(bar.close);
      }
      const fit = fitRegression(closes);
      cache.set(points, fit);
      return fit;
    },
  };
}
