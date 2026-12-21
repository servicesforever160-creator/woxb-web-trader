import type { IChartApi, IPrimitivePaneView, ISeriesApi, Logical } from "lightweight-charts";
import { CANDLE_COLORS, LINE_COLOR } from "../constants/chart";
import type { ChartCandle, ChartSettings } from "../types/chart";
import { heikinAshi } from "./pricePatterns";

type Style = ChartSettings["type"];
type Context = CanvasRenderingContext2D;
type Coordinate = (value: number) => number;
const { upColor, downColor } = CANDLE_COLORS;

function drawBand(ctx: Context, bars: ChartCandle[], first: number, last: number, x: Coordinate, y: Coordinate) {
  const edge = (field: "high" | "low" | "close", reverse = false) => {
    for (let i = first; i <= last; i++) {
      const index = reverse ? last - (i - first) : i;
      ctx.lineTo(x(index), y(bars[index][field]));
    }
  };
  for (const field of ["high", "low", "close"] as const) {
    ctx.beginPath();
    edge(field);
    ctx.lineWidth = field === "close" ? 2 : 1;
    ctx.strokeStyle = field === "high" ? upColor : field === "low" ? downColor : LINE_COLOR;
    ctx.stroke();
    if (field !== "close") {
      edge("close", true);
      ctx.fillStyle = ctx.strokeStyle + "24";
      ctx.fill();
    }
  }
}

function drawKagi(ctx: Context, legs: ChartCandle[], first: number, last: number,
  x: Coordinate, y: Coordinate, spacing: number, ratio: number) {
  // Use solid, pixel-aligned strips so the right-angle joins stay closed at any zoom.
  const width = Math.max(1, Math.round(Math.min(5, spacing * 0.43) * ratio));
  const edge = (center: number) => Math.round((center - width / 2));
  for (let i = first; i <= last; i++) {
    const leg = legs[i];
    const up = leg.customValues?.kagiUp;
    const previousUp = legs[i - 1]?.customValues?.kagiUp ?? up;
    const left = edge(x(i));
    const start = edge(y(leg.open));
    const end = edge(y(leg.close));
    ctx.fillStyle = previousUp ? upColor : downColor;
    if (i > 0) {
      const previous = edge(x(i - 1));
      ctx.fillRect(previous, start, left - previous + width, width);
    }
    const top = Math.min(start, end);
    const bottom = Math.max(start, end) + width;
    if (up === previousUp) {
      ctx.fillRect(left, top, width, bottom - top);
    } else {
      const pivot = Math.round(y(legs[i - 2]?.close ?? legs[0].open));
      ctx.fillStyle = upColor;
      ctx.fillRect(left, top, width, pivot - top);
      ctx.fillStyle = downColor;
      ctx.fillRect(left, pivot, width, bottom - pivot);
    }
  }
}

function drawPointFigure(ctx: Context, columns: ChartCandle[], first: number, last: number,
  x: Coordinate, y: Coordinate, spacing: number, series: ISeriesApi<"Candlestick">, paneHeight: number) {
  const start = series.coordinateToPrice(0);
  const end = series.coordinateToPrice(paneHeight);
  if (start === null || end === null) return;
  const visibleHigh = Math.max(start, end);
  const visibleLow = Math.min(start, end);
  ctx.lineWidth = 1;
  ctx.lineCap = "butt";
  for (let i = first; i <= last; i++) {
    const { high, low, customValues } = columns[i];
    const step = Number(customValues?.pnfStep);
    if (!step) continue;
    const up = step > 0;
    const center = x(i);
    const size = Math.abs(step);
    // Skip offscreen boxes before iterating, even when a single move spans millions of ticks.
    const from = Math.max(0, Math.ceil((high - visibleHigh) / size - 0.5));
    const to = Math.min(Math.round((high - low) / size), Math.floor((high - visibleLow) / size + 0.5));
    if (from > to) continue;
    ctx.strokeStyle = up ? upColor : downColor;
    if (to - from > paneHeight) {
      const top = y(high - from * size);
      const bottom = y(high - to * size);
      const width = Math.max(1, spacing * 0.75);
      ctx.fillStyle = ctx.strokeStyle;
      ctx.fillRect(center - width / 2, Math.min(top, bottom), width, Math.max(1, Math.abs(bottom - top)));
      continue;
    }

    // Each glyph occupies one grid cell. The horizontal zoom and price scale are independent.
    const halfWidth = spacing * (up ? 0.49 : 0.43);
    ctx.beginPath();
    for (let n = from; n <= to; n++) {
      const price = high - n * size;
      const upper = y(price + size / 2);
      const lower = y(price - size / 2);
      if (up) {
        ctx.moveTo(center - halfWidth, upper);
        ctx.lineTo(center + halfWidth, lower);
        ctx.moveTo(center + halfWidth, upper);
        ctx.lineTo(center - halfWidth, lower);
      } else {
        const mid = (upper + lower) / 2;
        ctx.moveTo(center + halfWidth, mid);
        ctx.ellipse(center, mid, halfWidth, Math.max(0.25, (Math.abs(lower - upper) - 1) / 2), 0, 0, 2 * Math.PI);
      }
    }
    ctx.stroke();
  }
}

// Draw each style using the same coordinates as its crosshair, drawings and indicators.
export function createPriceStyleLayer(chart: IChartApi, series: ISeriesApi<"Candlestick">) {
  let active: Style | undefined;
  let data: ChartCandle[] = [];
  const scale = chart.timeScale();
  const view: IPrimitivePaneView = {
    renderer: () => ({
      draw(target) {
        const range = scale.getVisibleLogicalRange();
        const type = active;
        if (!type || !range || !data.length) return;
        const first = Math.max(0, Math.floor(range.from) - 1);
        const last = Math.min(data.length - 1, Math.ceil(range.to) + 1);
        if (first > last) return;
        const spacing = scale.options().barSpacing;
        const origin = scale.logicalToCoordinate(first as Logical);
        if (origin === null) return;
        const x = (i: number) => origin + (i - first) * spacing;
        const y = (price: number) => series.priceToCoordinate(price) ?? NaN;
        if (type === "kagi") {
          target.useBitmapCoordinateSpace(({ context, horizontalPixelRatio, verticalPixelRatio }) => {
            drawKagi(context, data, first, last, i => x(i) * horizontalPixelRatio,
              price => y(price) * verticalPixelRatio, spacing, horizontalPixelRatio);
          });
          return;
        }
        if (type === "renko" || type === "lineBreak") {
          // Round shared edges in device pixels to avoid seams at fractional zoom levels.
          target.useBitmapCoordinateSpace(({ context, horizontalPixelRatio, verticalPixelRatio }) => {
            const edge = (index: number) => Math.round((x(index) - spacing / 2) * horizontalPixelRatio);
            for (let i = first; i <= last; i++) {
              const { open, close } = data[i];
              const start = Math.round(y(open) * verticalPixelRatio);
              const end = Math.round(y(close) * verticalPixelRatio);
              const left = edge(i);
              context.fillStyle = close > open ? upColor : downColor;
              context.fillRect(left, Math.min(start, end), Math.max(1, edge(i + 1) - left), Math.max(1, Math.abs(end - start)));
            }
          });
          return;
        }
        target.useMediaCoordinateSpace(({ context: ctx, mediaSize }) => {
          if (type === "hlcArea") return drawBand(ctx, data, first, last, x, y);
          if (type === "pointFigure") return drawPointFigure(ctx, data, first, last, x, y, spacing, series, mediaSize.height);
          let maxVolume = 0;
          if (type === "volume") {
            for (let i = first; i <= last; i++) maxVolume = Math.max(maxVolume, data[i].volume);
          }
          for (let i = first; i <= last; i++) {
            const bar = data[i];
            const reference = type === "hollow" || type === "columns" ? data[i - 1]?.close ?? bar.open : bar.open;
            ctx.fillStyle = ctx.strokeStyle = bar.close >= reference ? upColor : downColor;
            const ratio = maxVolume > 0 ? Math.sqrt(Math.max(0, bar.volume) / maxVolume) : 1;
            const width = Math.max(1, Math.round(spacing * (type === "volume" ? 0.2 + 0.75 * ratio : 0.78)));
            const left = Math.round(x(i) - width / 2);
            const mid = Math.floor(x(i)) + 0.5;
            const close = y(bar.close);
            if (type === "columns") {
              ctx.fillRect(left, close, width, mediaSize.height - close);
              continue;
            }
            const high = y(bar.high);
            const low = y(bar.low);
            if (type === "highLow") {
              ctx.fillRect(left, Math.min(high, low), width, Math.max(1, Math.abs(low - high)));
              continue;
            }
            const open = y(bar.open);
            const top = Math.min(open, close);
            const height = Math.max(1, Math.abs(close - open));
            ctx.beginPath();
            ctx.moveTo(mid, Math.min(high, low));
            ctx.lineTo(mid, top);
            ctx.moveTo(mid, top + height);
            ctx.lineTo(mid, Math.max(high, low));
            ctx.stroke();
            if (type === "hollow" && bar.close >= bar.open && width > 2 && height > 2) {
              ctx.strokeRect(left + 0.5, top + 0.5, width - 1, height - 1);
            } else {
              ctx.fillRect(left, top, width, height);
            }
          }
        });
      },
    }),
  };
  const views = [view];
  series.attachPrimitive({ paneViews: () => active ? views : [] });

  return (candles: ChartCandle[], type?: Style) => {
    active = type;
    data = !type ? [] : type === "heikinAshi" ? heikinAshi(candles) : candles;
  };
}
