import type { ChartCandle } from "../types/chart";
import type { GhostInputs, LineStyle } from "../types/chartDrawings";
import type { Point } from "./lineDrawings";

export const GHOST = {
  guide: "#92999f", ghostUp: "#26a69a", ghostDown: "#ef5350",
  ghostBorder: "#858d97", ghostWick: "#90979d", ghostOpacity: 50,
};

// Freeze volatility at the first click so streaming prices never reroll a drawing.
export function ghostInputs(bars: ChartCandle[], tick: number, seed: number): GhostInputs {
  const ranges = bars.map(bar => bar.high - bar.low).filter(n => n > 0).sort((a, b) => a - b);
  const median = ranges[Math.floor(ranges.length / 2)] ?? tick * 10;
  const range = Math.max(1, Math.round(median / tick));
  return { tick, seed, range, variance: Math.round(range * 0.65) };
}

type GhostBar = { x: number; open: number; close: number; high: number; low: number };
export type GhostLayout = { bars: GhostBar[]; width: number };

// Index each sample independently so panning can skip off-screen bars.
function noise(seed: number, index: number) {
  let n = seed + Math.imul(index, 0x9e3779b9);
  n = Math.imul(n ^ (n >>> 16), 0x21f0aaad);
  n = Math.imul(n ^ (n >>> 15), 0x735a2d97);
  return ((n ^ (n >>> 15)) >>> 0) / 4294967296;
}

export function ghostLayout(
  points: Point[], inputs: GhostInputs, style: LineStyle, spacing: number, paneWidth: number, tickHeight: number,
): GhostLayout {
  const bars: GhostBar[] = [];
  const width = Math.max(1, Math.floor(spacing * 0.65));
  const range = (style.ghostRange ?? inputs.range) * tickHeight;
  const spread = (style.ghostVariance ?? inputs.variance) * tickHeight;
  for (let leg = 1; leg < points.length; leg++) {
    const a = points[leg - 1], b = points[leg];
    const dx = b.x - a.x;
    if (Math.max(a.x, b.x) < -width || Math.min(a.x, b.x) > paneWidth + width) continue;
    const count = Math.max(1, Math.round(Math.abs(dx) / spacing));
    const step = dx / count;
    const seed = inputs.seed ^ Math.imul(leg, 0x45d9f3b);
    const sample = (i: number, channel: number) => noise(seed, i * 4 + channel);
    // Blend neighboring offsets for short runs, returning exactly to every vertex.
    const level = (i: number) => {
      if (i === 0) return a.y;
      if (i === count) return b.y;
      const drift = sample(i, 0) + 0.65 * sample(i - 1, 0) + 0.35 * sample(i - 2, 0) - 1;
      return a.y + (b.y - a.y) * i / count + drift * range * 1.45;
    };
    const left = step ? (-width - a.x) / step : 0;
    const right = step ? (paneWidth + width - a.x) / step : count;
    const from = Math.max(1, Math.ceil(Math.min(left, right)));
    const to = Math.min(count, Math.floor(Math.max(left, right)));
    let start = level(from - 1);
    for (let i = from; i <= to; i++) {
      const end = level(i);
      const open = dx < 0 ? end : start;
      const close = dx < 0 ? start : end;
      const height = Math.max(tickHeight, range + (sample(i, 1) * 2 - 1) * spread);
      const wicks = Math.max(height * 0.12, height - Math.abs(close - open));
      const upper = wicks * sample(i, 2);
      bars.push({
        x: a.x + step * i, open, close,
        high: Math.min(open, close) - upper,
        low: Math.max(open, close) + wicks - upper,
      });
      start = end;
    }
  }
  return { bars, width };
}

export function drawGhost(ctx: CanvasRenderingContext2D, { bars, width }: GhostLayout, style: LineStyle, maskColor?: string) {
  const alpha = (style.ghostOpacity ?? GHOST.ghostOpacity) / 100;
  if (alpha <= 0) return;
  ctx.save();
  ctx.lineWidth = 0.8;
  for (const { x, open, close, high, low } of bars) {
    const center = Math.round(x) + 0.5;
    const top = Math.min(open, close);
    const height = Math.max(1, Math.abs(close - open));
    ctx.globalAlpha = maskColor ? 1 : alpha * 0.85;
    ctx.fillStyle = maskColor ?? style.ghostWick ?? GHOST.ghostWick;
    ctx.fillRect(center - 0.5, high, 1, top - high);
    ctx.fillRect(center - 0.5, top + height, 1, Math.max(0, low - top - height));
    ctx.globalAlpha = maskColor ? 1 : alpha;
    ctx.fillStyle = maskColor ?? (close <= open ? style.ghostUp ?? GHOST.ghostUp : style.ghostDown ?? GHOST.ghostDown);
    ctx.fillRect(center - width / 2, top, width, height);
    if (width >= 3) {
      ctx.strokeStyle = maskColor ?? style.ghostBorder ?? GHOST.ghostBorder;
      ctx.strokeRect(center - width / 2, top, width, height);
    }
  }
  ctx.restore();
}
