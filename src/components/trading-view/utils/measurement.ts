import type { DrawingPoint } from "../types/chartDrawings";
import { DRAWING_BLUE } from "../constants/chartDrawings";

type Point = { x: number; y: number };
export type MeasurementFormat = { precision: number; pipSize: number };

const compactVolume = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 2 });
const pipFormat = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 });

export function elapsed(seconds: number) {
  const s = Math.round(Math.abs(seconds));
  return [Math.floor(s / 86400) + "d", Math.floor(s / 3600) % 24 + "h",
    Math.floor(s / 60) % 60 + "m", s % 60 + "s"]
    .filter(part => !part.startsWith("0")).join(" ") || "0m";
}

export function measurementRows(first: DrawingPoint, last: DrawingPoint, bars: number,
  intervalSeconds: number, { precision, pipSize }: MeasurementFormat, price: (n: number) => string, volume: number) {
  // Use the displayed endpoints so the change matches the two price labels.
  const start = Number(first.price.toFixed(precision));
  const end = Number(last.price.toFixed(precision));
  const delta = end - start;
  const percent = start ? ` (${(delta / start * 100).toFixed(2)}%)` : "";
  const seconds = Number(last.time) - Number(first.time) + (last.barOffset - first.barOffset) * intervalSeconds;
  const rows = [
    price(delta) + percent + " " + pipFormat.format(delta / pipSize),
    bars + (Math.abs(bars) === 1 ? " bar, " : " bars, ") + elapsed(seconds),
  ];
  if (volume > 0) rows.push("Vol " + compactVolume.format(volume));
  return rows;
}

export function drawMeasurement(ctx: CanvasRenderingContext2D, a: Point, b: Point, rows: string[],
  pane: { width: number; height: number }, falling: boolean) {
  if (Math.min(a.x, b.x) > pane.width || Math.max(a.x, b.x) < 0
    || Math.min(a.y, b.y) > pane.height || Math.max(a.y, b.y) < 0) return;
  const cx = Math.floor((a.x + b.x) / 2) + 0.5;
  const cy = Math.floor((a.y + b.y) / 2) + 0.5;
  const dx = b.x - a.x, dy = b.y - a.y;
  ctx.save();
  ctx.fillStyle = ctx.strokeStyle = falling ? "#f23645" : DRAWING_BLUE;
  ctx.globalAlpha = 0.17;
  ctx.fillRect(a.x, a.y, dx, dy);
  ctx.globalAlpha = 1;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(a.x, cy);
  ctx.lineTo(b.x, cy);
  ctx.moveTo(cx, a.y);
  ctx.lineTo(cx, b.y);
  for (const side of [-5, 5]) {
    if (Math.abs(dx) > 10) {
      ctx.moveTo(b.x - Math.sign(dx) * 5, cy + side);
      ctx.lineTo(b.x, cy);
    }
    if (Math.abs(dy) > 10) {
      ctx.moveTo(cx + side, b.y - Math.sign(dy) * 5);
      ctx.lineTo(cx, b.y);
    }
  }
  ctx.stroke();

  const width = Math.min(pane.width - 8, Math.ceil(Math.max(...rows.map(row => ctx.measureText(row).width))) + 18);
  const height = 10 + rows.length * 20;
  if (width >= 32 && height <= pane.height) {
    const x = Math.max(4, Math.min(Math.floor(cx - width / 2), pane.width - width - 4));
    const above = Math.round(Math.min(a.y, b.y)) - height - 10;
    const below = Math.round(Math.max(a.y, b.y)) + 10;
    const preferAbove = (dy < 0 && above >= 0) || below + height > pane.height;
    const y = Math.max(0, Math.min(preferAbove ? above : below, pane.height - height));
    ctx.fillStyle = falling ? "#f7525f" : DRAWING_BLUE;
    ctx.beginPath();
    ctx.roundRect(x, y, width, height, 4);
    ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    rows.forEach((row, i) => ctx.fillText(row, x + width / 2, y + 15 + i * 20, width - 12));
  }
  ctx.restore();
}
