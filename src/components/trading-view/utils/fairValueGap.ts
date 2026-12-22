import type { IChartApi, IPrimitivePaneView, ISeriesApi, Logical } from "lightweight-charts";
import type { ChartCandle } from "../types/chart";
import type { FairValueGap, IndicatorPlot } from "../types/indicators";

export const GAP_EXTENSION = 20;

export function fairValueGap(bars: ChartCandle[], extension = GAP_EXTENSION): IndicatorPlot[] {
  const gaps: FairValueGap[] = [];
  const values = bars.map(() => NaN);
  let lowestClose = Infinity;
  let highestClose = -Infinity;

  // A reverse scan checks each zone against all later closes in linear time.
  // Wicks and closes inside the box leave the full original gap visible.
  for (let i = bars.length - 1; i >= 2; i--) {
    const first = bars[i - 2], middle = bars[i - 1], current = bars[i];
    const bullish = current.low > first.high && middle.close > first.high;
    const bearish = current.high < first.low && middle.close < first.low;
    if ((bullish && lowestClose >= first.high) || (bearish && highestClose <= first.low)) {
      const low = bullish ? first.high : current.high;
      const high = bullish ? current.low : first.low;
      gaps.push({ from: i - 2, to: i + extension, low, high, bullish });
      values[i] = (high + low) / 2;
    }
    lowestClose = Math.min(lowestClose, current.close);
    highestClose = Math.max(highestClose, current.close);
  }
  return [{ title: "Fair Value Gap", color: "#089981", values, gaps: gaps.reverse() }];
}

export function createGapLayer(chart: IChartApi, primary: ISeriesApi<"Candlestick">) {
  let zones: FairValueGap[] = [];
  let refresh: (() => void) | undefined;
  const scale = chart.timeScale();
  const background = chart.options().layout.background;
  const view: IPrimitivePaneView = {
    // The normal background pass runs after the grid and before candle bodies and wicks.
    zOrder: () => "normal",
    renderer: () => ({
      draw() {},
      drawBackground(target) {
        const range = scale.getVisibleLogicalRange();
        if (!range) return;
        target.useBitmapCoordinateSpace(({ context, horizontalPixelRatio, verticalPixelRatio }) => {
          for (const zone of zones) {
            if (zone.to < range.from - 1) continue;
            if (zone.from > range.to + 1) break;
            const left = scale.logicalToCoordinate(zone.from as Logical);
            const right = scale.logicalToCoordinate(zone.to as Logical);
            const upper = primary.priceToCoordinate(zone.high);
            const lower = primary.priceToCoordinate(zone.low);
            if (left === null || right === null || upper === null || lower === null) continue;
            const x = Math.round(left * horizontalPixelRatio);
            const y = Math.round(Math.min(upper, lower) * verticalPixelRatio);
            const width = Math.max(1, Math.round(right * horizontalPixelRatio) - x);
            const height = Math.max(1, Math.round(Math.max(upper, lower) * verticalPixelRatio) - y);
            // Tint the chart's base color so grid lines never show through the translucent fill.
            if ("color" in background) {
              context.fillStyle = background.color;
              context.fillRect(x, y, width, height);
            }
            context.fillStyle = zone.bullish ? "rgba(8, 153, 129, 0.30)" : "rgba(242, 54, 69, 0.30)";
            context.fillRect(x, y, width, height);
          }
        });
      },
    }),
  };
  const views = [view];
  const primitive = {
    attached({ requestUpdate }: { requestUpdate: () => void }) { refresh = requestUpdate; },
    detached() { refresh = undefined; },
    paneViews: () => views,
  };
  return (next: FairValueGap[]) => {
    const wasVisible = zones.length > 0;
    zones = next;
    if (!zones.length && wasVisible) primary.detachPrimitive(primitive);
    else if (zones.length && !wasVisible) primary.attachPrimitive(primitive);
    else refresh?.();
  };
}
