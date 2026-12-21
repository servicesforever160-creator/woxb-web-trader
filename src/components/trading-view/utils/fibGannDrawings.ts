import type { FibGannTool } from "../constants/chartDrawings";
import type { DrawingPoint, LineStyle } from "../types/chartDrawings";
import type { LineLayout, Point } from "./lineDrawings";

const retracement = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1];
const extension = [...retracement, 1.618, 2.618, 3.618, 4.236];
const colors = ["#787b86", "#f23645", "#ff9800", "#4caf50", "#089981", "#00bcd4", "#787b86", "#2962ff", "#e040fb", "#9c27b0", "#ec407a"];
const gannSlopes = [1 / 8, 1 / 4, 1 / 3, 1 / 2, 1, 2, 3, 4, 8];
const point = (x: number, y: number) => ({ x, y });
const mix = (a: Point, b: Point, t: number) => point(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t);
const tau = 2 * Math.PI;

// Constrain an anchor in screen space, then store its true time and price like any other drawing.
export function squareCorner(fixed: Point, cursor: Point, aspect = 1) {
  const dx = cursor.x - fixed.x, dy = cursor.y - fixed.y;
  const span = (Math.abs(dx) + Math.abs(dy) * aspect) / (1 + aspect * aspect);
  return point(fixed.x + (dx < 0 ? -span : span), fixed.y + (dy > 0 ? span : -span) * aspect);
}

export function priceRatios(tool: string) {
  if (tool === "Fib Retracement") return retracement;
  if (tool === "Trend-Based Fib Extension") return extension;
  return [];
}

// Interpolate in price space before projection so the axis and lines agree on log scales.
export function fibPrices(tool: string, points: DrawingPoint[], style: LineStyle = {}) {
  const [a, b, c] = points;
  const extend = tool === "Trend-Based Fib Extension";
  if (!a || !b || (extend && !c)) return [];
  const origin = extend ? c.price : style.reversed ? a.price : b.price;
  const change = extend ? b.price - a.price : a.price - b.price;
  const delta = style.reversed ? -change : change;
  return priceRatios(tool).flatMap((level, i) => Array.isArray(style.hiddenLevels) && style.hiddenLevels.includes(level)
    ? [] : [{ level, color: style.color ?? colors[i], price: origin + delta * level }]);
}

export function layoutFibGann(tool: FibGannTool, layout: LineLayout, style: LineStyle, anchors: DrawingPoint[],
  priceY: (price: number) => number | null, format: (price: number) => string) {
  const { handles: [a, b, c], pane: { width, height }, segments, bands, labels } = layout;
  if (!a || !b) return;
  const dx = b.x - a.x, dy = b.y - a.y;
  const radius = Math.hypot(dx, dy);
  const angle = Math.atan2(dy, dx);
  const reach = Math.hypot(width, height) + Math.hypot(a.x, a.y);
  const dash = style.dash === "dashed" ? [6, 4] : style.dash === "dotted" ? [2, 3] : [];
  const stroke = { width: style.width ?? 1, dash };
  const ink = (i: number) => style.color ?? colors[i % colors.length];
  const line = (a: Point, b: Point, color = ink(0)) => segments.push({ a, b, color, ...stroke });
  const guide = (a: Point, b: Point) => segments.push({ a, b, color: ink(0), width: 1, dash: [5, 4] });
  const shade = (points: Point[], color: string, opacity = 0.09) => {
    if (style.fill !== false) bands.push({ points, color, opacity });
  };
  const label = (at: Point, text: string, color: string) => {
    if (style.showLevels === false || at.y < 0 || at.y > height || at.x < 0 || at.x > width) return;
    if (labels.some(other => Math.abs(at.y - other.at.y) < 14 && Math.abs(at.x - other.at.x) < 55)) return;
    labels.push({ at, text, color });
  };
  const curve = (steps: number, sample: (t: number) => Point, color: string) => {
    const points = Array.from({ length: steps + 1 }, (_, i) => sample(i / steps));
    (layout.paths ??= []).push({ points, color, ...stroke });
    return points;
  };
  const polar = (r: number, theta: number) => point(a.x + r * Math.cos(theta), a.y + r * Math.sin(theta));

  if (tool === "Fib Retracement" || tool === "Trend-Based Fib Extension") {
    guide(a, b);
    if (c) guide(b, c);
    const left = Math.min(a.x, b.x, c?.x ?? a.x);
    const right = Math.max(a.x, b.x, c?.x ?? b.x, style.extendRight ? width : -Infinity);
    if (right < 0 || left > width) return;
    let previous: number | undefined;
    for (const { price, level, color } of fibPrices(tool, anchors, style)) {
      const y = priceY(price);
      if (y === null || !Number.isFinite(y)) continue;
      line(point(left, y), point(right, y), color);
      if (previous !== undefined) shade([point(left, previous), point(right, previous), point(right, y), point(left, y)], color);
      label(point(Math.min(width - 60, Math.max(60, left + 56)), y - 5), level + " (" + format(price) + ")", color);
      previous = y;
    }
    return;
  }

  if (tool === "Fib Time Zone" || tool === "Trend-Based Fib Time") {
    guide(a, b);
    if (tool === "Trend-Based Fib Time" && !c) return;
    if (c) guide(b, c);
    const origin = c ?? a;
    const times = c ? extension : [0, 1, 2, 3, 5, 8, 13, 21, 34, 55, 89, 144, 233, 377, 610];
    let prev = origin.x;
    times.forEach((level, i) => {
      const x = origin.x + dx * level;
      line(point(x, 0), point(x, height), ink(i));
      if (i) shade([point(prev, 0), point(x, 0), point(x, height), point(prev, height)], ink(i), 0.05);
      label(point(x, height - 16), String(level), ink(i));
      prev = x;
    });
    return;
  }

  if (tool === "Fib Channel") {
    if (!c || !radius) { line(a, b); return; }
    // Project the third anchor perpendicular to the baseline, including vertical channels.
    const distance = ((c.y - a.y) * dx - (c.x - a.x) * dy) / radius;
    const offset = (p: Point, t: number) => point(p.x - dy / radius * distance * t, p.y + dx / radius * distance * t);
    const along = ((c.x - a.x) * dx + (c.y - a.y) * dy) / (radius * radius);
    const start = mix(a, b, Math.min(0, along));
    const finish = mix(a, b, Math.max(1, along));
    let last = 0;
    extension.slice(0, 8).forEach((t, i) => {
      const p = offset(start, t), q = offset(finish, t);
      line(p, q, ink(i));
      if (i) shade([offset(start, last), offset(finish, last), q, p], ink(i));
      const at = mix(p, q, 0.12);
      label(point(at.x, at.y - 5), String(t), ink(i));
      last = t;
    });
    return;
  }

  if (tool === "Pitchfan" || tool === "Fib Speed Resistance Fan" || tool === "Gann Fan") {
    let previous: Point | undefined;
    const ray = (target: Point, text: string, color: string) => {
      const vx = target.x - a.x, vy = target.y - a.y;
      const size = Math.hypot(vx, vy);
      if (size < 0.001) return;
      const far = mix(a, target, reach / size);
      line(a, far, color);
      if (previous) shade([a, previous, far], color, 0.07);
      previous = far;
      const edge = Math.min(vx ? ((vx > 0 ? width - 26 : 26) - a.x) / vx : Infinity,
        vy ? ((vy > 0 ? height - 18 : 18) - a.y) / vy : Infinity);
      if (edge > 0) label(mix(a, target, edge), text, color);
    };
    if (tool === "Pitchfan") {
      if (!c) { guide(a, b); return; }
      guide(b, c);
      retracement.forEach((t, i) => ray(mix(b, c, t), String(t), ink(i)));
    } else if (tool === "Gann Fan") {
      gannSlopes.forEach((s, i) => ray(point(b.x, a.y + dy * s), s < 1 ? "1×" + 1 / s : s + "×1", ink(i)));
    } else {
      const levels = retracement.slice(1);
      levels.forEach((t, i) => ray(point(b.x, a.y + dy * t), String(t), ink(i + 1)));
      levels.slice(0, -1).reverse().forEach((t, i) => ray(point(a.x + dx * t, b.y), String(t), ink(levels.length - i - 1)));
    }
    return;
  }

  if (tool === "Fib Spiral") {
    if (!radius) return;
    // Each quarter turn grows by phi. The spiral passes through the second anchor at turn zero.
    const phi = (1 + Math.sqrt(5)) / 2;
    const turns = Math.max(1, Math.min(48, Math.ceil(Math.log(reach / radius) / Math.log(phi))));
    curve((turns + 16) * 24, t => {
      const quarter = (turns + 16) * t - 16;
      return polar(radius * phi ** quarter, angle + (style.reversed ? -1 : 1) * quarter * Math.PI / 2);
    }, layout.color);
    return;
  }

  if (tool === "Fib Circles" || tool === "Fib Speed Resistance Arcs" || tool === "Fib Wedge") {
    guide(a, b);
    if (!radius) return;
    const wedge = tool === "Fib Wedge";
    const half = tool === "Fib Speed Resistance Arcs" && !style.fullCircles;
    const start = wedge ? angle : half && dy < 0 ? Math.PI : 0;
    const end = c ? Math.atan2(c.y - a.y, c.x - a.x) : angle + Math.PI / 4;
    const sweep = wedge ? Math.atan2(Math.sin(end - angle), Math.cos(end - angle)) : half ? Math.PI : tau;
    const levels = wedge ? retracement : extension.slice(0, 9);
    if (wedge) {
      const boundary = polar(radius, end);
      if (c) layout.handles[2] = boundary;
      line(a, boundary);
    }
    let inner = [a];
    levels.slice(1).forEach((t, i) => {
      const color = ink(i + 1);
      const steps = Math.max(10, Math.min(256, Math.ceil(Math.abs(sweep) * Math.sqrt(radius * t))));
      const outer = curve(steps, u => polar(radius * t, start + sweep * u), color);
      shade([...outer, ...inner.slice().reverse()], color, 0.06);
      const at = polar(radius * t, wedge ? angle + sweep / 2 : half ? start + Math.PI / 2 : -Math.PI / 2);
      label(point(at.x, at.y - 4), String(t), color);
      inner = outer;
    });
    return;
  }

  // Box and both square variants share a normalized price/time grid.
  const square = tool !== "Gann Box";
  const grid = square ? [0, 0.25, 0.5, 0.75, 1] : [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 1];
  const origin = style.reversed ? b : a;
  const opposite = style.reversed ? a : b;
  const at = (u: number, v: number) => point(origin.x + u * (opposite.x - origin.x), origin.y + v * (opposite.y - origin.y));
  grid.forEach((t, i) => {
    const color = ink(i);
    line(at(t, 0), at(t, 1), color);
    line(at(0, t), at(1, t), color);
    if (i) shade([at(0, grid[i - 1]), at(1, grid[i - 1]), at(1, t), at(0, t)], color, 0.07);
    label(point(at(t, 0).x, origin.y + (origin.y > opposite.y ? 14 : -5)), String(t), color);
    label(point(origin.x + (origin.x < opposite.x ? -20 : 20), at(0, t).y + 4), String(t), color);
  });
  if (square && style.showFans !== false) {
    gannSlopes.forEach((s, i) => line(origin, at(Math.min(1, 1 / s), Math.min(1, s)), ink(i)));
  }
  if (square && style.showArcs !== false) {
    grid.slice(1).forEach((r, i) => curve(64, t => at(r * Math.cos(t * Math.PI / 2), r * Math.sin(t * Math.PI / 2)), ink(i + 1)));
  }
}
