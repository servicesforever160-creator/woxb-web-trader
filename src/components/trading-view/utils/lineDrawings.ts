import type { IChartApi, ISeriesApi } from "lightweight-charts";
import { layoutFibGann } from "./fibGannDrawings";
import { timeCoordinate } from "./priceTimeline";
import { layoutShape } from "./shapeDrawings";
import { layoutPattern } from "./patternDrawings";
import { defaultDrawingColor, DRAWING_BLUE, isAnnotationTool, isShapeTool, isPitchforkTool, isPatternTool, isFibGannTool, isProjectionTool } from "../constants/chartDrawings";
import { layoutProjection } from "./projectionDrawings";
import { drawGhost, type GhostLayout } from "./ghostFeed";
import { drawPosition, type positionStats } from "./positionDrawing";
import type { CandleIndex } from "./projectionData";
import type { ChartDrawing } from "../types/chartDrawings";
import type { createRegressionCache } from "./regression";

export type Point = { x: number; y: number };
type Pane = { width: number; height: number };
type Segment = { a: Point; b: Point; color: string; width: number; dash: number[] };
type Band = { points: Point[]; color: string; opacity: number };
type Label = { at: Point; text: string; badge?: boolean; color?: string };
export type LineLayout = {
  annotation?: { x: number; y: number; w: number; h: number };
  marker?: Point[];
  paths?: { points: Point[]; opacity?: number; color: string; width: number; dash: number[] }[];
  ghost?: GhostLayout;
  position?: ReturnType<typeof positionStats>;
  segments: Segment[]; bands: Band[]; labels: Label[]; handles: Point[]; color: string; pane: Pane;
};
const RED = "#f23645";
const mix = (a: Point, b: Point, t = 0.5) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

export function layoutLineTool(
  drawing: ChartDrawing, points: Point[], pane: Pane, chart: IChartApi,
  series: ISeriesApi<"Candlestick">, regression: ReturnType<typeof createRegressionCache>,
  candles: CandleIndex, intervalSeconds: number,
) {
  const [a, b, c] = points;
  const { tool, style = {} } = drawing;
  const { width, height } = pane;
  const color = tool === "Ghost Feed" ? DRAWING_BLUE : style.color ?? defaultDrawingColor(tool);
  const thickness = style.width ?? 2;
  const pattern = style.dash === "dashed" ? [6, 4] : style.dash === "dotted" ? [2, 3] : [];
  const segments: Segment[] = [];
  const bands: Band[] = [];
  const labels: Label[] = [];
  const handles = [...points];
  const layout = { segments, bands, labels, handles, color, pane };
  if (isAnnotationTool(tool)) {
    if (b) segments.push({ a, b, color, width: 1.5, dash: [] });
    return layout;
  }
  if (isShapeTool(tool)) {
    layoutShape(tool, layout, style, pattern, drawing.closed);
    return layout;
  }
  if (isPatternTool(tool)) {
    layoutPattern(tool, layout, style, drawing.points, pattern);
    return layout;
  }
  if (isFibGannTool(tool)) {
    layoutFibGann(tool, layout, style, drawing.points, price => series.priceToCoordinate(price), price => series.priceFormatter().format(price));
    return layout;
  }
  if (isProjectionTool(tool)) {
    layoutProjection(drawing, layout, chart, series, candles, intervalSeconds);
    return layout;
  }
  const line = (a: Point, b: Point, stroke = color, width = thickness, dash = pattern) =>
    segments.push({ a, b, color: stroke, width, dash });
  const band = (a: Point, b: Point, c: Point, d: Point, fill = color, opacity = 0.13) => {
    if (style.fill !== false) bands.push({ points: [a, b, d, c], color: fill, opacity });
  };
  const channel = (a: Point, b: Point, c: Point, d: Point) => {
    band(a, b, c, d);
    line(a, b);
    line(c, d);
    line(mix(a, c), mix(b, d), color, 1, [5, 4]);
  };

  if (tool === "Horizontal Line" || tool === "Horizontal Ray" || tool === "Cross Line") {
    if (tool !== "Horizontal Ray" || a.x < width) {
      line(tool === "Horizontal Ray" ? a : { x: 0, y: a.y }, { x: width, y: a.y });
    }
  }
  if (tool === "Vertical Line" || tool === "Cross Line") {
    line({ x: a.x, y: 0 }, { x: a.x, y: height });
  }
  if (b) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const angle = Math.atan2(dy, dx);
    const reach = Math.hypot(width, height) + Math.max(...points.map(p => Math.hypot(p.x, p.y)));
    const extend = (p: Point, radians: number) => ({
      x: p.x + reach * Math.cos(radians), y: p.y + reach * Math.sin(radians),
    });

    if (tool === "Ray" || tool === "Extended Line") {
      if (dx || dy) line(tool === "Ray" ? a : extend(a, angle + Math.PI), extend(a, angle));
    } else if (tool === "Regression Trend") {
      const fit = regression.get(drawing.points);
      if (fit) {
        const [first, last] = drawing.points.map(p => Number(timeCoordinate(chart, p.time)));
        const left = Math.min(first, last);
        const right = Math.max(first, last);
        const span = (style.deviation ?? 2) * fit.deviation;
        const point = (x: number, price: number) => ({ x, y: Number(series.priceToCoordinate(price)) });
        const start = point(left, fit.start);
        const end = point(right, fit.end);
        const topLeft = point(left, fit.start + span);
        const topRight = point(right, fit.end + span);
        const bottomLeft = point(left, fit.start - span);
        const bottomRight = point(right, fit.end - span);
        // The user's two clicks select bars. The fitted price, not the click height,
        // determines the location of each editing handle.
        handles[0] = first < last ? start : end;
        handles[1] = first < last ? end : start;
        band(topLeft, topRight, start, end, color, 0.30);
        band(start, end, bottomLeft, bottomRight, RED, 0.30);
        line(topLeft, topRight);
        line(bottomLeft, bottomRight);
        line(start, end, RED, 1, [6, 4]);
        if (style.showCorrelation !== false && fit.correlation !== null) {
          labels.push({ at: { x: left, y: bottomLeft.y + 17 }, text: String(fit.correlation) });
        }
      }
    } else if (c && tool === "Parallel Channel") {
      // Keep the channel ends aligned to their bars across time and price zooms.
      if (Math.abs(dx) > 0.001) {
        const offset = c.y - a.y - (c.x - a.x) * dy / dx;
        const start = { x: a.x, y: a.y + offset };
        const end = { x: b.x, y: b.y + offset };
        handles[2] = mix(start, end);
        channel(a, b, start, end);
      } else {
        channel(a, b, { x: c.x, y: a.y }, { x: c.x, y: b.y });
        handles[2] = { x: c.x, y: (a.y + b.y) / 2 };
      }
    } else if (c && tool === "Flat Top/Bottom") {
      handles[2] = { x: (a.x + b.x) / 2, y: c.y };
      channel(a, b, { x: a.x, y: c.y }, { x: b.x, y: c.y });
    } else if (c && tool === "Disjoint Channel") {
      channel(a, b, c, { x: c.x + dx, y: c.y + dy });
    } else if (c && isPitchforkTool(tool)) {
      const center = mix(b, c);
      const origin = tool === "Schiff Pitchfork" ? { x: a.x, y: (a.y + b.y) / 2 }
        : tool === "Pitchfork" ? a : mix(a, b);
      const direction = Math.atan2(center.y - origin.y, center.x - origin.x);
      const far = (p: Point) => extend(p, direction);
      line(b, c, color, 1);
      if (origin !== a) line(a, origin, color, 1, [3, 4]);
      for (const tip of [b, c]) {
        const outer = tool === "Inside Pitchfork" ? mix(center, tip) : tip;
        const inner = mix(center, outer);
        const innerColor = style.color ?? "#089981";
        band(center, far(center), inner, far(inner), innerColor, 0.12);
        band(inner, far(inner), outer, far(outer), color, 0.12);
        line(inner, far(inner), innerColor, 1);
        line(outer, far(outer));
      }
      line(origin, far(center), style.color ?? RED);
    } else {
      line(a, b);
      if (tool === "Trend Angle") {
        const radius = Math.min(40, Math.hypot(dx, dy));
        const arcPoint = (t: number) => ({
          x: a.x + radius * Math.cos(t * angle), y: a.y + radius * Math.sin(t * angle),
        });
        line(a, arcPoint(0), color, 1, [3, 3]);
        for (let i = 0; i < 32; i++) line(arcPoint(i / 32), arcPoint((i + 1) / 32), color, 1, []);
        labels.push({ at: { x: a.x + radius + 24, y: a.y }, text: (-angle * 180 / Math.PI).toFixed(1) + "°", badge: true });
      } else if (tool === "Info Line") {
        const [first, last] = drawing.points;
        const change = last.price - first.price;
        const percent = first.price ? " (" + (change / first.price * 100).toFixed(2) + "%)" : "";
        const bars = Math.round(Math.abs(dx) / chart.timeScale().options().barSpacing);
        const text = Number(change.toPrecision(6)) + percent + " · " + bars + " bars · " + (-angle * 180 / Math.PI).toFixed(1) + "°";
        labels.push({ at: { x: (a.x + b.x) / 2, y: Math.min(a.y, b.y) - 18 }, text, badge: true });
      }
    }
  }
  return layout;
}

export function nearSegment(a: Point, b: Point, x: number, y: number, tolerance = 5) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const t = ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1);
  const u = Math.min(1, Math.max(0, t));
  const ex = x - a.x - dx * u;
  const ey = y - a.y - dy * u;
  return ex * ex + ey * ey <= tolerance * tolerance;
}

export function hitLine({ handles, segments, position, ghost, paths, marker, annotation }: LineLayout, x: number, y: number) {
  const index = handles.findIndex(p => Math.hypot(x - p.x, y - p.y) <= 8);
  if (index >= 0) return index;
  if (annotation && x >= annotation.x - 3 && x <= annotation.x + annotation.w + 3
    && y >= annotation.y - 3 && y <= annotation.y + annotation.h + 3) return handles.length === 2 ? 1 : -1;
  if (ghost?.bars.some(bar => Math.abs(x - bar.x) <= ghost.width / 2 + 3 && y >= bar.high - 3 && y <= bar.low + 3)) return -1;
  if (position !== undefined) {
    const [entry, target, stop, end] = handles;
    if (x >= entry.x && x <= end.x && y >= Math.min(target.y, stop.y) && y <= Math.max(target.y, stop.y)) return -1;
  }
  if (marker) {
    const points = marker;
    // Filled arrow markers can also be picked up by their interior.
    let inside = false;
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
      const a = points[i], b = points[j];
      if ((a.y > y) !== (b.y > y) && x < a.x + (b.x - a.x) * (y - a.y) / (b.y - a.y)) inside = !inside;
    }
    if (inside) return -1;
  }
  for (const { points, width } of paths ?? []) {
    for (let i = 1; i < points.length; i++) {
      if (nearSegment(points[i - 1], points[i], x, y, Math.max(5, width / 2 + 2))) return -1;
    }
  }
  for (const { a, b } of segments) {
    if (nearSegment(a, b, x, y)) return -1; // Drag the entire drawing.
  }
  return null;
}

function tracePath(ctx: CanvasRenderingContext2D, points: Point[]) {
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
}

export function maskDrawingGrid(ctx: CanvasRenderingContext2D, drawing: ChartDrawing, layout: LineLayout, background: string) {
  if (layout.ghost) drawGhost(ctx, layout.ghost, drawing.style ?? {}, background);
  if (!layout.bands.length && drawing.tool !== "Highlighter") return;
  ctx.save();
  ctx.fillStyle = background;
  for (const { points, opacity } of layout.bands) {
    if (opacity <= 0) continue;
    tracePath(ctx, points);
    ctx.fill();
  }
  if (drawing.tool === "Highlighter") {
    ctx.lineJoin = ctx.lineCap = "round";
    ctx.strokeStyle = background;
    for (const { points, width, dash } of layout.paths ?? []) {
      ctx.lineWidth = width;
      ctx.setLineDash(dash);
      tracePath(ctx, points);
      ctx.stroke();
    }
  }
  ctx.restore();
}

export function drawBands(ctx: CanvasRenderingContext2D, layout: LineLayout) {
  if (!layout.bands.length) return;
  ctx.save();
  for (const { points, color, opacity } of layout.bands) {
    ctx.fillStyle = color;
    ctx.globalAlpha = opacity;
    tracePath(ctx, points);
    ctx.fill();
  }
  ctx.restore();
}

export function drawLineTool(ctx: CanvasRenderingContext2D, drawing: ChartDrawing, layout: LineLayout, background: string, fontFamily: string) {
  const { segments, labels, handles, color, pane } = layout;
  ctx.save();
  if (layout.ghost) drawGhost(ctx, layout.ghost, drawing.style ?? {});
  for (const { a, b, color, width, dash } of segments) {
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    ctx.setLineDash(dash);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }
  for (const { points, color, width, dash, opacity } of layout.paths ?? []) {
    ctx.save();
    if (isShapeTool(drawing.tool)) {
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      ctx.globalAlpha = opacity ?? 1;
    }
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    ctx.setLineDash(dash);
    tracePath(ctx, points);
    ctx.stroke();
    ctx.restore();
  }
  ctx.setLineDash([]);
  const pattern = isPatternTool(drawing.tool);
  const outline = pattern || isFibGannTool(drawing.tool);
  ctx.textAlign = "center";
  ctx.font = pattern ? "500 " + (drawing.style?.textSize ?? 12) + "px " + fontFamily : "11px " + fontFamily;
  for (const { at, text, badge, color: labelColor } of labels) {
    const compact = badge && pattern;
    const half = Math.ceil(ctx.measureText(text).width / 2) + (compact ? 4 : 6);
    const halfHeight = compact ? (drawing.style?.textSize ?? 12) / 2 + 4 : 11;
    if (at.x < -half || at.x > pane.width + half) continue;
    const x = Math.max(half, Math.min(at.x, pane.width - half));
    const inset = compact ? halfHeight : 12;
    const y = Math.max(inset, Math.min(at.y, pane.height - inset));
    ctx.fillStyle = labelColor ?? color;
    if (badge) {
      ctx.beginPath();
      ctx.roundRect(x - half, y - halfHeight, 2 * half, 2 * halfHeight, compact ? 3 : 4);
      ctx.fill();
      ctx.fillStyle = compact ? drawing.style?.textColor ?? "#fff" : "#fff";
    } else if (outline) {
      // Keep small level labels legible where they cross candles and fan lines.
      ctx.strokeStyle = background;
      ctx.lineWidth = 3;
      ctx.lineJoin = "round";
      ctx.strokeText(text, x, y);
    }
    ctx.fillText(text, x, y + (compact ? (drawing.style?.textSize ?? 12) / 3 : badge ? 4 : 0));
  }
  if (drawing.caption) {
    const [first, second] = layout.position !== undefined ? [handles[0], handles[3]] : handles;
    const anchor = second ? mix(first, second) : first ?? layout.paths?.[0]?.points[0];
    ctx.font = (drawing.style?.textSize ?? 14) + "px " + fontFamily;
    ctx.fillStyle = drawing.style?.textColor ?? color;
    if (anchor) ctx.fillText(drawing.caption, anchor.x, anchor.y + (layout.position !== undefined ? 4 : -12), pane.width - 8);
  }
  if (layout.position !== undefined) {
    drawPosition(ctx, drawing, layout, background, fontFamily);
  } else if (!drawing.locked && (drawing.id < 0 || drawing.selected || drawing.activeAnchor !== undefined)) {
    ctx.lineWidth = 2;
    ctx.strokeStyle = color;
    ctx.fillStyle = background;
    handles.forEach(({ x, y }, i) => {
      ctx.beginPath();
      ctx.arc(x, y, drawing.activeAnchor === i ? 6 : 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    });
  }
  ctx.restore();
}
