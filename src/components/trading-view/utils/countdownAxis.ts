import { MismatchDirection, type IChartApi, type ISeriesApi, type ISeriesPrimitive } from "lightweight-charts";
import { CANDLE_COLORS, LINE_COLOR } from "../constants/chart";
import type { ChartSettings } from "../types/chart";
import { candleCountdown } from "./candleCountdown";

export function attachCandleCountdown(
  chart: IChartApi,
  series: ISeriesApi<"Candlestick">,
  type: ChartSettings["type"],
  intervalSeconds: number,
  accessibleTimer: HTMLSpanElement,
) {
  let price = NaN;
  let start = NaN;
  let color = LINE_COLOR;
  let text = "";
  let padding = "";
  let repaint: (() => void) | undefined;

  function tick() {
    const remaining = candleCountdown(start, intervalSeconds, Date.now()) ?? "--:--";
    if (remaining === text) return;
    text = remaining;
    accessibleTimer.textContent = text;
    repaint?.();
  }

  function readLatest() {
    const bar = series.dataByIndex(Number.MAX_SAFE_INTEGER, MismatchDirection.NearestLeft);
    if (!bar || !("close" in bar)) {
      price = start = NaN;
    } else {
      start = Number(bar.time) * 1000;
      price = bar.close;
      // Two spaces approximate one digit in the chart font. Center MM:SS under the price.
      padding = " ".repeat(Math.max(0, series.priceFormatter().format(price).length - 5));
      if (!["line", "markers", "step", "area"].includes(type)) {
        color = bar.close >= bar.open ? CANDLE_COLORS.upColor : CANDLE_COLORS.downColor;
      }
    }
    tick();
  }

  const coordinate = () => Number.isFinite(price) ? series.priceToCoordinate(price) ?? -1 : -1;
  const views = [{
    // A subpixel offset sorts the timer just after the current price. The axis
    // handles the actual label spacing, including nearby position labels.
    coordinate: () => coordinate() + 0.000001,
    visible: () => {
      const y = coordinate();
      return y >= 0 && y < chart.paneSize().height;
    },
    tickVisible: () => false,
    text: () => padding + text + padding,
    textColor: () => "#fff",
    backColor: () => color,
  }];
  const primitive: ISeriesPrimitive = {
    attached: ({ requestUpdate }) => { repaint = requestUpdate; },
    priceAxisViews: () => views,
  };
  series.attachPrimitive(primitive);
  readLatest();
  series.subscribeDataChanged(readLatest);
  const timer = window.setInterval(tick, 1000);
  return (removed: boolean) => {
    window.clearInterval(timer);
    if (removed) return;
    series.unsubscribeDataChanged(readLatest);
    series.detachPrimitive(primitive);
  };
}
