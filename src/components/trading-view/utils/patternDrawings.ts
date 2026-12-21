import type { CycleTool, PatternTool, WaveTool } from "../constants/chartDrawings";
import type { DrawingPoint, LineStyle } from "../types/chartDrawings";
import type { LineLayout, Point } from "./lineDrawings";

export function usesPatternBadges(tool: PatternTool) {
  return tool === "XABCD Pattern" || tool === "ABCD Pattern";
}

export const waveSequences: Record<WaveTool, string> = {
  "Elliott Impulse Wave (12345)": "12345",
  "Elliott Correction Wave (ABC)": "ABC",
  "Elliott Triangle Wave (ABCDE)": "ABCDE",
  "Elliott Double Combo Wave (WXY)": "WXY",
  "Elliott Triple Combo Wave (WXYXZ)": "WXYXZ",
};

const midpoint = (a: Point, b: Point) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

function layoutCycles(tool: CycleTool, layout: LineLayout, style: LineStyle, dash: number[]) {
  const { handles: [a, b], pane: { width, height }, color } = layout;
  const stroke = { color, width: style.width ?? 2, dash };
  const vertical = (x: number) => layout.segments.push({ a: { x, y: 0 }, b: { x, y: height }, ...stroke });
  if (!b || Math.abs(b.x - a.x) < 1) {
    if (tool === "Cyclic Lines") vertical(a.x);
    return;
  }

  const step = Math.abs(b.x - a.x);
  const origin = Math.min(a.x, b.x);
  const extend = style.extendLeft ?? tool !== "Cyclic Lines";
  // Start at the first visible interval, even when both anchors are far off screen.
  const first = Math.max(extend ? -Infinity : 0, Math.floor(-origin / step));
  const start = origin + first * step;
  if (start > width) return;
  const paths = layout.paths ??= [];
  if (tool === "Sine Line") {
    // The two handles sit on adjacent extrema, separated by half a period.
    const mid = (a.y + b.y) / 2;
    const amplitude = (a.y - b.y) / 2;
    const left = Math.max(0, start);
    const steps = Math.max(1, Math.ceil((width - left) / Math.min(3, step / 14)));
    const points = Array.from({ length: steps + 1 }, (_, i) => {
      const x = left + i * (width - left) / steps;
      return { x, y: mid + amplitude * Math.cos(Math.PI * (x - a.x) / step) };
    });
    paths.push({ ...stroke, points });
    return;
  }

  const count = Math.ceil((width - start) / step);
  for (let i = 0; i < count; i++) {
    const left = start + step * i;
    const right = left + step;
    if (tool === "Cyclic Lines" || style.cycleLines) vertical(left);
    if (tool === "Cyclic Lines") {
      if (style.fill && (first + i) % 2 === 0) {
        layout.bands.push({ points: [{ x: left, y: 0 }, { x: right, y: 0 }, { x: right, y: height }, { x: left, y: height }],
          color, opacity: 0.08 });
      }
      continue;
    }
    const radius = step / 2;
    const steps = Math.max(6, Math.min(160, Math.ceil(3 * Math.sqrt(radius))));
    const points = Array.from({ length: steps + 1 }, (_, j) => {
      const angle = Math.PI * j / steps;
      return { x: left + radius * (1 - Math.cos(angle)), y: a.y + (style.reversed ? 1 : -1) * radius * Math.sin(angle) };
    });
    paths.push({ ...stroke, points });
    if (style.fill) layout.bands.push({ points, color, opacity: 0.08 });
  }
}

export function layoutPattern(tool: PatternTool, layout: LineLayout, style: LineStyle, anchors: DrawingPoint[], dash: number[]) {
  const { handles: pts, segments, labels, bands, color } = layout;
  if (!pts.length) return;
  if (tool === "Cyclic Lines" || tool === "Time Cycles" || tool === "Sine Line") {
    layoutCycles(tool, layout, style, dash);
    return;
  }

  const badge = usesPatternBadges(tool);
  const textColor = badge ? color : style.textColor ?? color;
  const wave = Object.hasOwn(waveSequences, tool) ? waveSequences[tool as WaveTool] : undefined;
  const guide = (a: Point, b: Point) => {
    if (style.showGuides === false) return;
    const dotted = tool === "ABCD Pattern";
    segments.push({ a, b, color, width: dotted ? style.width ?? 2 : 1, dash: dotted ? [2, 4] : badge ? [1, 2] : [5, 4] });
  };
  const fill = (...points: Point[]) => {
    if (style.fill !== false) bands.push({ points, color, opacity: badge ? 0.15 : 0.12 });
  };
  const label = (index: number, text: string) => {
    const p = pts[index];
    if (!p || style.showPointLabels === false || !text) return;
    const neighbor = pts[index - 1] ?? pts[1];
    const above = neighbor && p.y < neighbor.y;
    const offset = (style.textSize ?? 12) / 2 + 9;
    const at = { x: p.x, y: p.y + (badge ? (above ? -offset : offset) : (above ? -13 : 22)) };
    labels.push({ at, text, color: textColor, badge });
  };
  // Ratios use absolute price differences, independent of chart zoom and scale mode.
  const ratio = (from: number, to: number, base: number, end: number, at: Point) => {
    if (style.showRatios === false) return;
    const value = Math.abs((anchors[to].price - anchors[from].price) / (anchors[end].price - anchors[base].price));
    if (!Number.isFinite(value)) return;
    labels.push({ at: badge ? at : { x: at.x, y: at.y + 4 }, text: value.toFixed(3), color: textColor, badge });
  };

  for (let i = 1; i < pts.length; i++) {
    segments.push({ a: pts[i - 1], b: pts[i], color, width: style.width ?? 2, dash });
  }
  if (wave) {
    pts.forEach((_, i) => {
      if (!i && style.showWaveOrigin === false) return;
      const token = i ? wave[i - 1] : "0";
      label(i, style.waveNotation === "Plain" ? token : style.waveNotation === "Brackets" ? "[" + token + "]" : "(" + token + ")");
    });
    if (tool === "Elliott Triangle Wave (ABCDE)") {
      if (pts[3]) guide(pts[1], pts[3]);
      if (pts[4]) guide(pts[2], pts[4]);
    }
    return;
  }

  const [a, b, c, d, e, f, g] = pts;
  if (tool === "Head and Shoulders") {
    label(1, "Left Shoulder");
    label(3, "Head");
    label(5, "Right Shoulder");
    if (c) fill(a, b, c);
    if (e) {
      fill(c, d, e);
      // Extend the neckline through the two troughs, including inverse formations.
      const slope = (e.y - c.y) / (e.x - c.x);
      const onNeck = (p: Point) => ({ x: p.x, y: c.y + (p.x - c.x) * slope });
      if (Math.abs(e.x - c.x) > 1) guide(onNeck(a), onNeck(g ?? f ?? e));
      else guide(c, e);
    }
    if (g) fill(e, f, g);
    return;
  }
  if (tool === "Three Drives Pattern") {
    ["", "1", "A", "2", "C", "3"].forEach((text, i) => label(i, text));
    for (let i = 2; i < Math.min(pts.length, 6); i++) {
      const left = pts[i - 2], right = pts[i];
      guide(left, right);
      ratio(i - 1, i, i - 2, i - 1, midpoint(left, right));
    }
    if (f) fill(b, d, f, e, c);
    return;
  }

  const harmonic = tool === "XABCD Pattern" || tool === "Cypher Pattern";
  pts.forEach((_, i) => label(i, (harmonic ? "XABCD" : "ABCD")[i]));
  if (!c) return;

  if (tool === "Triangle Pattern") {
    guide(a, c);
    if (!d) return;
    guide(b, d);
    fill(a, c, d, b);
    const u = { x: c.x - a.x, y: c.y - a.y };
    const v = { x: d.x - b.x, y: d.y - b.y };
    const determinant = u.x * v.y - u.y * v.x;
    if (Math.abs(determinant) < 1e-6) return;
    const t = ((b.x - a.x) * v.y - (b.y - a.y) * v.x) / determinant;
    const s = ((b.x - a.x) * u.y - (b.y - a.y) * u.x) / determinant;
    if (t > 1 && s > 1 && t < 10 && s < 10 && style.showGuides !== false) {
      const tip = { x: a.x + u.x * t, y: a.y + u.y * t };
      guide(c, tip);
      guide(d, tip);
      fill(c, tip, d);
    }
    return;
  }

  guide(a, c);
  ratio(1, 2, 0, 1, midpoint(a, c));
  if (harmonic) fill(a, b, c);
  if (!d) return;
  guide(b, d);
  if (tool === "Cypher Pattern") {
    guide(a, d);
    ratio(0, 3, 0, 1, midpoint(a, d));
    if (e) {
      guide(c, e);
      fill(c, d, e);
      ratio(3, 4, 0, 3, midpoint(c, e));
    }
    return;
  }
  ratio(2, 3, 1, 2, midpoint(b, d));
  if (tool === "ABCD Pattern") {
    if (style.fill) fill(a, b, d, c);
  } else if (e) {
    fill(c, d, e);
    guide(c, e);
    guide(a, e);
    ratio(3, 4, 2, 3, midpoint(c, e));
    // AD / XA is displayed on the X-D diagonal.
    ratio(1, 4, 0, 1, midpoint(a, e));
  }
}
