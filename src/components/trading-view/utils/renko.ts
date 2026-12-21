import type { UTCTimestamp } from "lightweight-charts";
import type { ChartCandle } from "../types/chart";

// A bad tick or a price discontinuity must not allocate millions of bricks.
const MAX_BRICKS = 50_000;

export function renkoBricks(bars: ChartCandle[], size: number, precision: number): ChartCandle[] {
  if (!bars.length || !(size > 0)) return [];
  const scale = 10 ** precision;
  const box = Math.round(size * scale);
  if (!box) return [];
  // Work in integer ticks on a fixed grid, so a one-tick rounding error cannot create a brick.
  let level = Math.round(bars[0].open * scale / box);
  let trend = 0;
  let volume = 0;
  const bricks: ChartCandle[] = [];
  for (const bar of bars) {
    volume += bar.volume;
    const delta = Math.round(bar.close * scale) - level * box;
    const direction = Math.sign(delta);
    const steps = Math.floor(Math.abs(delta) / box);
    const reversal = trend !== 0 && direction !== trend;
    if (steps < (reversal ? 2 : 1)) continue;
    // A reversal skips the previous brick's body. Each remaining step gets its own column.
    const count = steps - Number(reversal);
    level += direction * steps;
    trend = direction;
    const retained = Math.min(count, MAX_BRICKS);
    if (bricks.length + retained > MAX_BRICKS * 2) bricks.splice(0, bricks.length - MAX_BRICKS);
    for (let i = 0; i < retained; i++) {
      const end = level - direction * (retained - i - 1);
      const open = (end - direction) * box / scale;
      const close = end * box / scale;
      bricks.push({
        // Lightweight Charts needs ascending unique times. Keep all bricks within their source second.
        time: (bar.time + i / MAX_BRICKS) as UTCTimestamp,
        open, close, high: Math.max(open, close), low: Math.min(open, close),
        volume: volume / count,
      });
    }
    volume = 0;
  }
  return bricks.length > MAX_BRICKS ? bricks.slice(-MAX_BRICKS) : bricks;
}
