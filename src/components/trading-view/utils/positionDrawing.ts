import type { ChartDrawing, LineStyle, PositionInputs } from "../types/chartDrawings";
import type { LineLayout, Point } from "./lineDrawings";

export const TARGET_COLOR = "#089981";
export const STOP_COLOR = "#f23645";
export const DEFAULT_POSITION: PositionInputs = {
  precision: 5, balance: 1000, risk: 250, quantityPrecision: 0,
};

const ticksFormat = new Intl.NumberFormat("en-US");

export function positionStats(
  entry: number, target: number, stop: number, current: number | undefined,
  inputs: PositionInputs, long: boolean,
) {
  const { precision, balance, risk, quantityPrecision } = inputs;
  // Do price arithmetic in ticks so labels and the simulated result use the same levels.
  const scale = 10 ** precision;
  const atEntry = Math.round(entry * scale);
  const rewardTicks = Math.abs(Math.round(target * scale) - atEntry);
  const riskTicks = Math.abs(Math.round(stop * scale) - atEntry);
  if (!riskTicks || !rewardTicks || !atEntry) return null;

  const ratio = rewardTicks / riskTicks;
  const units = risk * scale / riskTicks;
  const quantityScale = 10 ** quantityPrecision;
  const quantity = Math.floor(units * quantityScale) / quantityScale;
  const pnl = current === undefined ? null : (Math.round(current * scale) - atEntry) * (long ? 1 : -1) / scale;
  const formatLevel = (name: string, ticks: number, amount: number) =>
    name + ": " + (ticks / scale).toFixed(precision) + " (" + (100 * ticks / atEntry).toFixed(3)
    + "%) " + ticksFormat.format(ticks) + ", Amount: " + Number(amount.toFixed(2));

  return {
    target: formatLevel("Target", rewardTicks, balance + risk * ratio),
    stop: formatLevel("Stop", riskTicks, balance - risk),
    pnl: "Open P&L: " + (pnl === null ? "—" : pnl.toFixed(precision)) + ", Qty: " + quantity.toFixed(quantityPrecision),
    ratio: "Risk/Reward Ratio: " + Number(ratio.toFixed(2)),
    positive: pnl === null || pnl >= 0,
  };
}

export function layoutPosition(drawing: ChartDrawing, layout: LineLayout, current: number | undefined) {
  const [a, b, c] = layout.handles;
  const { style = {}, points } = drawing;
  const target = style.targetColor ?? TARGET_COLOR;
  const stop = style.stopColor ?? STOP_COLOR;
  const end = { x: b.x, y: a.y };
  const targetHandle = { x: a.x, y: b.y };
  const stopHandle = { x: a.x, y: c.y };
  layout.handles = [a, targetHandle, stopHandle, end];
  if (style.fill !== false) {
    layout.bands.push(
      { points: [a, end, b, targetHandle], color: target, opacity: style.targetOpacity ?? 0.2 },
      { points: [a, end, c, stopHandle], color: stop, opacity: style.stopOpacity ?? 0.2 },
    );
  }
  layout.segments.push({ a, b: end, color: "#787b86", width: 1, dash: [] });
  layout.position = positionStats(points[0].price, points[1].price, points[2].price, current,
    drawing.position ?? DEFAULT_POSITION, drawing.tool === "Long Position");
}

function drawStats(
  ctx: CanvasRenderingContext2D, layout: LineLayout, style: LineStyle,
) {
  const { position: stats, pane, handles } = layout;
  if (!stats) return;
  const [entry, target, stop, end] = handles;
  if (end.x < 0 || entry.x > pane.width) return;
  const center = (entry.x + end.x) / 2;
  const targetColor = style.targetColor ?? TARGET_COLOR;
  const stopColor = style.stopColor ?? STOP_COLOR;
  const size = style.textSize ?? 12;
  const lineHeight = size + 1;
  const textColor = style.textColor ?? "#ffffff";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "500 " + size + "px Arial";

  function badge(rows: string[], y: number, color: string, outline = false) {
    const maxWidth = Math.max(1, pane.width - 8);
    const w = Math.min(maxWidth, Math.ceil(Math.max(...rows.map(row => ctx.measureText(row).width))) + 10);
    const h = rows.length * lineHeight + 7;
    const x = Math.max(4, Math.min(pane.width - w - 4, center - w / 2));
    const top = Math.max(2, Math.min(pane.height - h - 2, y - h / 2));
    ctx.beginPath();
    ctx.roundRect(x, top, w, h, 4);
    ctx.fillStyle = color;
    ctx.fill();
    if (outline) {
      ctx.lineWidth = 1;
      ctx.strokeStyle = textColor;
      ctx.stroke();
    }
    ctx.fillStyle = textColor;
    rows.forEach((text, i) => ctx.fillText(text, x + w / 2, top + 4 + (i + 0.5) * lineHeight, Math.max(1, w - 10)));
  }

  const dir = target.y < stop.y ? 1 : -1;
  const gap = lineHeight * 1.5 + 10;
  const topLimit = (pane.width < 500 ? 55 : 3) + (lineHeight + 7) / 2;
  const bottomLimit = pane.height - (lineHeight + 7) / 2 - 3;
  const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(n, max));
  const middle = clamp(entry.y - dir * (lineHeight + 17), topLimit + gap, bottomLimit - gap);
  const above = (level: Point, direction: number) => level.y - direction * (lineHeight / 2 + 17);
  const targetY = above(target, dir);
  const stopY = above(stop, -dir);
  const upper = clamp(dir > 0 ? targetY : stopY, topLimit, middle - gap);
  const lower = clamp(dir > 0 ? stopY : targetY, middle + gap, bottomLimit);
  badge([stats.target], dir > 0 ? upper : lower, targetColor);
  badge([stats.stop], dir > 0 ? lower : upper, stopColor);
  badge([stats.pnl, stats.ratio], middle, stats.positive ? targetColor : stopColor, true);
}

export function drawPosition(
  ctx: CanvasRenderingContext2D, drawing: ChartDrawing, layout: LineLayout, background: string,
) {
  const active = drawing.selected || drawing.activeAnchor !== undefined;
  if (active || drawing.style?.alwaysShowStats) drawStats(ctx, layout, drawing.style ?? {});
  if (!active || drawing.locked) return;
  ctx.strokeStyle = "#2962ff";
  ctx.fillStyle = background;
  ctx.lineWidth = 2;
  layout.handles.forEach(({ x, y }, index) => {
    ctx.beginPath();
    if (index === 0) ctx.arc(x, y, 5.5, 0, Math.PI * 2);
    else ctx.roundRect(x - 5.5, y - 5.5, 11, 11, 2.5);
    ctx.fill();
    ctx.stroke();
  });
}
