import type { ShapeTool } from "../constants/chartDrawings";
import type { LineStyle } from "../types/chartDrawings";
import type { LineLayout, Point } from "./lineDrawings";

const tau = Math.PI * 2;
const distance = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y);
const midpoint = (a: Point, b: Point) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

export function shapeFill(tool: ShapeTool) {
  return tool === "Rectangle" || tool === "Rotated rectangle" || tool === "Circle"
    || tool === "Ellipse" || tool === "Triangle" || tool === "Arc" || tool === "Polyline";
}

export function shapeWidth(tool: ShapeTool) {
  return tool === "Highlighter" ? 16 : 2;
}

function samples(length: number, at: (t: number) => Point) {
  const count = Math.min(512, Math.max(24, Math.ceil(length / 4)));
  return Array.from({ length: count + 1 }, (_, i) => at(i / count));
}

// The third point picks which of the two circular arcs between the endpoints to draw.
function arc(a: Point, b: Point, c: Point) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const x = c.x - a.x, y = c.y - a.y;
  const det = 2 * (dx * y - dy * x);
  if (Math.abs(det) < 0.001) return [a, c, b];
  const u = dx * dx + dy * dy, v = x * x + y * y;
  const center = { x: a.x + (u * y - v * dy) / det, y: a.y + (v * dx - u * x) / det };
  const radius = distance(center, a);
  const angle = (p: Point) => Math.atan2(p.y - center.y, p.x - center.x);
  const start = angle(a);
  const delta = (angle(b) - start + tau) % tau;
  const sweep = (angle(c) - start + tau) % tau > delta ? delta - tau : delta;
  return samples(radius * Math.abs(sweep), t => ({
    x: center.x + radius * Math.cos(start + t * sweep),
    y: center.y + radius * Math.sin(start + t * sweep),
  }));
}

// Interpolate through the moved handles so both bends remain under the pointer.
function curve(a: Point, b: Point, c: Point, d?: Point) {
  const length = distance(a, c) + (d ? distance(c, d) + distance(d, b) : distance(c, b));
  return samples(length, t => {
    const q = 1 - t;
    const at = (key: keyof Point) => d
      ? q * (1 - 3 * t) * (2 - 3 * t) * a[key] / 2 + 4.5 * t * q * ((2 - 3 * t) * c[key] + (3 * t - 1) * d[key])
        + t * (3 * t - 1) * (3 * t - 2) * b[key] / 2
      : q * (1 - 2 * t) * a[key] + 4 * q * t * c[key] + t * (2 * t - 1) * b[key];
    return { x: at("x"), y: at("y") };
  });
}

export function layoutShape(tool: ShapeTool, layout: LineLayout, style: LineStyle, dash: number[], closed = false) {
  const { handles, color, bands } = layout;
  const [a, b, c, d] = handles;
  if (!a) return;
  const width = style.width ?? shapeWidth(tool);
  const paths = layout.paths ??= [];
  const stroke = (points: Point[], opacity = 1) => paths.push({ points, color, width, dash, opacity });
  const polygon = (points: Point[], closed = true) => {
    stroke(closed ? [...points, points[0]] : points);
    if (style.fill !== false) bands.push({ points, color, opacity: 0.15 });
  };
  const marker = (points: Point[]) => {
    layout.marker = points;
    bands.push({ points, color, opacity: 1 });
    paths.push({ points: [...points, points[0]], color, width: 1, dash: [] });
  };

  if (tool === "Brush" || tool === "Highlighter") {
    // Freehand strokes move as a unit. Their individual samples are not edit handles.
    layout.handles = [];
    stroke(handles, tool === "Highlighter" ? 0.38 : 1);
    return;
  }
  if (tool === "Arrow mark up" || tool === "Arrow mark down") {
    const sign = tool === "Arrow mark up" ? 1 : -1;
    marker([[0,0],[10,11],[4,11],[4,21],[-4,21],[-4,11],[-10,11]]
      .map(([x, y]) => ({ x: a.x + x, y: a.y + sign * y })));
    return;
  }
  if (!b) return;
  const length = distance(a, b);
  const ux = length ? (b.x - a.x) / length : 1;
  const uy = length ? (b.y - a.y) / length : 0;
  const local = (x: number, y: number) => ({ x: a.x + ux * x - uy * y, y: a.y + uy * x + ux * y });
  const normal = c ? (c.y - a.y) * ux - (c.x - a.x) * uy : 0;
  if (tool === "Arrow marker") {
    const size = Math.min(length / 3, 9 + 2 * width);
    const neck = length - 1.7 * size;
    marker([local(0, -size / 3), local(neck, -size / 3), local(neck, -size), b,
      local(neck, size), local(neck, size / 3), local(0, size / 3)]);
  } else if (tool === "Arrow" || tool === "Path") {
    stroke(handles);
    const tip = handles.at(-1)!, prev = handles.at(-2)!;
    const angle = Math.atan2(tip.y - prev.y, tip.x - prev.x);
    const size = Math.min(distance(tip, prev) * 0.7, 9 + 2 * width);
    const side = (offset: number) => ({ x: tip.x - size * Math.cos(angle + offset), y: tip.y - size * Math.sin(angle + offset) });
    paths.push({ points: [side(-0.48), tip, side(0.48)], color, width, dash: [] });
  } else if (tool === "Rectangle") {
    const right = { x: b.x, y: a.y }, left = { x: a.x, y: b.y };
    polygon([a, right, b, left]);
    handles.push(right, left, midpoint(a, right), midpoint(right, b), midpoint(left, b), midpoint(a, left));
  } else if (tool === "Circle" || (tool === "Ellipse" && c)) {
    const radius = tool === "Circle" ? length : length / 2;
    const minor = tool === "Circle" ? radius : normal;
    const offset = tool === "Circle" ? 0 : radius;
    if (c) handles[2] = local(offset, minor);
    polygon(samples(tau * Math.max(radius, Math.abs(minor)), t =>
      local(offset + radius * Math.cos(t * tau), minor * Math.sin(t * tau))));
  } else if (tool === "Rotated rectangle" && c) {
    handles[2] = local(length, normal);
    polygon([a, b, handles[2], local(0, normal)]);
  } else if ((tool === "Triangle" || (tool === "Polyline" && closed)) && c) {
    polygon(handles);
  } else if (tool === "Polyline") {
    stroke(handles);
  } else if (tool === "Arc" && c) {
    polygon(arc(a, b, c), false);
  } else if ((tool === "Curve" || tool === "Double curve") && c) {
    stroke(curve(a, b, c, d));
  } else {
    stroke([a, b]);
  }
}
