import type { IChartApi, ISeriesApi, UTCTimestamp } from "lightweight-charts";
import { isPositionTool } from "../constants/chartDrawings";
import { GHOST, ghostLayout } from "./ghostFeed";
import { layoutPosition } from "./positionDrawing";
import type { ChartDrawing, DrawingPoint } from "../types/chartDrawings";
import type { LineLayout, Point } from "./lineDrawings";
import { anchoredVwap, volumeProfile, type CandleIndex } from "./projectionData";

const GREEN = "#089981";
const RED = "#f23645";
const dashed = [5, 4];
const number = (value: number) => Number(value.toPrecision(6)).toString();
const change = (base: number, amount: number) => number(amount) +
  (base ? " (" + (amount / base * 100).toFixed(2) + "%)" : "");

function elapsed(seconds: number) {
  const minutes = Math.round(Math.abs(seconds) / 60);
  return [Math.floor(minutes / 1440) + "d", Math.floor(minutes / 60) % 24 + "h", minutes % 60 + "m"]
    .filter(part => !part.startsWith("0")).join(" ") || "0m";
}

export function layoutProjection(
  drawing: ChartDrawing, layout: LineLayout, chart: IChartApi,
  series: ISeriesApi<"Candlestick">, candles: CandleIndex, intervalSeconds: number,
) {
  const { tool, points, style = {} } = drawing;
  const [first, last] = points;
  const { handles, color, segments, bands, labels } = layout;
  const [a, b, c] = handles;
  const scale = chart.timeScale();
  const spacing = scale.options().barSpacing;
  const price = (n: number) => series.priceFormatter().format(n);
  const y = (n: number) => Number(series.priceToCoordinate(n));
  const time = (point: DrawingPoint) => Number(point.time) + Math.round(point.barOffset) * intervalSeconds;
  const width = style.width ?? 2;
  const pattern = style.dash === "dashed" ? dashed : style.dash === "dotted" ? [2, 3] : [];
  function line(a: Point, b: Point, stroke = color, weight = width, dash = pattern) {
    segments.push({ a, b, color: stroke, width: weight, dash });
  }
  function rect(a: Point, b: Point, fill = color, opacity = 0.14) {
    if (style.fill !== false) bands.push({
      points: [a, { x: b.x, y: a.y }, b, { x: a.x, y: b.y }], color: fill, opacity,
    });
  }
  function badge(x: number, y: number, text: string, fill = color) {
    labels.push({ at: { x, y }, text, color: fill, badge: true });
  }
  function arrow(a: Point, b: Point) {
    line(a, b);
    const angle = Math.atan2(b.y - a.y, b.x - a.x);
    for (const dir of [-0.55, 0.55]) {
      line(b, { x: b.x - Math.cos(angle + dir) * 8, y: b.y - Math.sin(angle + dir) * 8 }, color, width, []);
    }
  }

  if (tool === "Ghost Feed") {
    if (!drawing.ghost || !b) return;
    const tickHeight = Math.abs(y(first.price + drawing.ghost.tick) - a.y);
    layout.ghost = ghostLayout(handles, drawing.ghost, style, spacing, layout.pane.width, tickHeight);
    const guide = (style.color ?? GHOST.guide) + "99";
    for (let i = 1; i < handles.length; i++) {
      line(handles[i - 1], handles[i], guide, style.width ?? 1);
    }
    return;
  }
  if (tool === "Anchored VWAP") {
    const data = anchoredVwap(candles.range(first));
    if (!data.length) {
      badge(a.x, a.y - 18, "No volume data");
      return;
    }
    const path = data.map(d => ({ x: Number(scale.timeToCoordinate(d.time)), y: y(d.price) }));
    handles[0] = path[0];
    if (path.length === 1) line(path[0], { ...path[0], x: path[0].x + spacing });
    for (let i = 1; i < path.length; i++) {
      if (path[i].x >= 0 && path[i - 1].x <= layout.pane.width) line(path[i - 1], path[i]);
    }
    const end = path[path.length - 1];
    badge(end.x, end.y - 16, "VWAP " + price(data[data.length - 1].price));
    return;
  }
  if (!b) return;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const mx = (a.x + b.x) / 2;
  const my = (a.y + b.y) / 2;
  const barIndex = (point: DrawingPoint) => Number(scale.timeToIndex(point.time)) + Math.round(point.barOffset);
  const count = Math.abs(barIndex(last) - barIndex(first));
  const duration = count + (count === 1 ? " bar, " : " bars, ") + elapsed(time(last) - time(first));
  const delta = last.price - first.price;
  const top = Math.min(a.y, b.y);
  const bottom = Math.max(a.y, b.y);
  const left = Math.min(a.x, b.x);
  const right = Math.max(a.x, b.x);

  if (isPositionTool(tool) && c) {
    const bar = candles.positionBar(last);
    const from = drawing.positionEntryTime;
    const to = drawing.positionExit?.time ?? bar?.time;
    const fromX = from === undefined ? null : scale.timeToCoordinate(from as UTCTimestamp);
    const toX = to === undefined ? null : scale.timeToCoordinate(to as UTCTimestamp);
    layoutPosition(drawing, layout, bar?.close, bar ? series.priceToCoordinate(bar.close) : null,
      fromX !== null && toX !== null ? { fromX, toX } : undefined);
  } else if (tool === "Forecast") {
    const [source, target, from, to] = dx >= 0 ? [first, last, a, b] as const : [last, first, b, a] as const;
    const move = target.price - source.price;
    const reached = candles.range(source, target).some(bar => bar.time >= time(source) && bar.time <= time(target)
      && (move >= 0 ? bar.high >= target.price : bar.low <= target.price));
    const finished = Number(candles.last()?.time) >= time(target);
    arrow(from, to);
    badge(from.x, from.y + (move > 0 ? 16 : -16), price(source.price));
    badge(to.x, to.y + (move > 0 ? -16 : 16), price(target.price) + " · " + change(source.price, move));
    if (reached || finished) badge(mx, my, reached ? "Success" : "Failure", reached ? GREEN : RED);
  } else if (tool === "Projection") {
    line(a, b);
    if (!c) return;
    const start = Math.atan2(dy, dx);
    const sweep = Math.atan2(c.y - a.y, c.x - a.x) - start;
    const angle = Math.atan2(Math.sin(sweep), Math.cos(sweep));
    const radius = Math.hypot(dx, dy);
    const arc = [b];
    for (let i = 1; i <= 64; i++) {
      const t = start + angle * i / 64;
      const p = { x: a.x + radius * Math.cos(t), y: a.y + radius * Math.sin(t) };
      line(arc[i - 1], p);
      arc.push(p);
    }
    handles[2] = arc[64];
    line(a, handles[2]);
    if (style.fill !== false) bands.push({ points: [a, ...arc], color, opacity: 0.16 });
  } else if (tool === "Fixed Range Volume Profile") {
    const format = series.options().priceFormat;
    const profile = volumeProfile(candles.range(first, last), style.profileRows ?? 24,
      format.type === "price" || format.type === "custom" ? format.minMove : 1e-8);
    if (!profile) {
      line(a, b, color, 1, dashed);
      badge(mx, my - 16, "No volume data");
      return;
    }
    const { bins, size, max, poc, lo, hi } = profile;
    const yTop = y(bins[bins.length - 1].low + size);
    const yBottom = y(bins[0].low);
    handles[0] = { x: a.x, y: yTop };
    handles[1] = { x: b.x, y: yBottom };
    line({ x: left, y: yTop }, { x: left, y: yBottom }, color, 1, dashed);
    line({ x: right, y: yTop }, { x: right, y: yBottom }, color, 1, dashed);
    const unit = Math.max(spacing, right - left) * 0.42 / max;
    bins.forEach((bin, i) => {
      const center = y(bin.low + size / 2);
      const weight = Math.max(1, Math.abs(y(bin.low + size) - y(bin.low)) - 1);
      const valueArea = i >= lo && i <= hi;
      const split = left + bin.up * unit;
      if (bin.up) line({ x: left, y: center }, { x: split, y: center }, valueArea ? color : "#7191b9", weight, []);
      if (bin.down) line({ x: split, y: center }, { x: split + bin.down * unit, y: center },
        valueArea ? "#efb036" : "#958a77", weight, []);
    });
    const level = bins[poc].low + size / 2;
    line({ x: left, y: y(level) }, { x: right, y: y(level) }, RED);
    badge(right, y(level), "POC " + price(level), RED);
  } else if (tool === "Bars Pattern") {
    const bars = drawing.pattern ?? candles.range(first, last);
    if (!bars.length) return;
    const candle = (x: number, open: number, high: number, low: number, close: number, w: number) => {
      if (x < -w || x > layout.pane.width + w) return;
      line({ x, y: y(high) }, { x, y: y(low) }, color, 1, []);
      const openY = y(open);
      const closeY = y(close);
      line({ x, y: openY }, { x, y: closeY === openY ? openY + 1 : closeY }, color, Math.max(1, w * 0.6 * width / 2), []);
    };
    const order = style.flipped ? [...bars].reverse() : bars;
    const step = dx / Math.max(1, bars.length - 1);
    const project = (price: number) => first.price + (price - order[0].open) * (style.mirrored ? -1 : 1);
    order.forEach((bar, i) => candle(a.x + step * i, project(bar.open), project(bar.high),
      project(bar.low), project(bar.close), Math.abs(step)));
    handles[1] = { x: b.x, y: y(project(order[order.length - 1].close)) };
  } else {
    const showPrice = tool !== "Date Range";
    const showTime = tool !== "Price Range";
    rect(a, b);
    if (showPrice) {
      line(a, { x: b.x, y: a.y }, color, 1);
      line(b, { x: a.x, y: b.y }, color, 1);
      arrow({ x: mx, y: a.y }, { x: mx, y: b.y });
    }
    if (showTime) {
      line(a, { x: a.x, y: b.y }, color, 1);
      line(b, { x: b.x, y: a.y }, color, 1);
      arrow({ x: a.x, y: my }, { x: b.x, y: my });
    }
    const label = [showPrice && change(first.price, delta), showTime && duration].filter(Boolean).join(" · ");
    badge(mx, dy < 0 ? top - 16 : bottom + 16, label);
  }
}
