import type { ChartCandle } from "../types/chart";
import type { DrawingPoint } from "../types/chartDrawings";

export function createCandleIndex() {
  let bars: ChartCandle[] = [];
  const indices = new Map<number, number>();
  const index = (point: DrawingPoint) => indices.get(Number(point.time)) ?? -1;
  return {
    set(next: ChartCandle[]) {
      bars = next;
      indices.clear();
      next.forEach((bar, i) => indices.set(bar.time, i));
    },
    range(a: DrawingPoint, b?: DrawingPoint) {
      const first = index(a);
      const last = b ? index(b) : bars.length - 1;
      if (first < 0 || last < 0) return [];
      return bars.slice(Math.min(first, last), Math.max(first, last) + 1);
    },
    volumeBetween(a: DrawingPoint, b: DrawingPoint) {
      if (!indices.has(Number(a.time)) || !indices.has(Number(b.time))) return 0;
      const start = index(a) + Math.round(a.barOffset);
      const end = index(b) + Math.round(b.barOffset);
      let total = 0;
      const last = Math.min(bars.length - 1, Math.max(start, end));
      for (let i = Math.max(0, Math.min(start, end)); i <= last; i++) {
        if (bars[i].volume > 0) total += bars[i].volume;
      }
      return total;
    },
    positionBar(end: DrawingPoint) {
      const last = Math.min(index(end) + Math.round(end.barOffset), bars.length - 1);
      return bars[last];
    },
    recent: () => bars.slice(-32),
    last: () => bars.at(-1),
  };
}

export type CandleIndex = ReturnType<typeof createCandleIndex>;

export function anchoredVwap(bars: ChartCandle[]) {
  let weighted = 0;
  let volume = 0;
  const result: { time: ChartCandle["time"]; price: number }[] = [];
  for (const bar of bars) {
    if (bar.volume > 0) {
      volume += bar.volume;
      weighted += (bar.high + bar.low + bar.close) / 3 * bar.volume;
    }
    if (volume) result.push({ time: bar.time, price: weighted / volume });
  }
  return result;
}

// Only OHLCV is available. Distribute each candle's volume by price overlap,
// using candle direction as the estimate of up/down volume.
export function volumeProfile(bars: ChartCandle[], rows: number, tick: number, countVisits = false) {
  if (!bars.length) return null;
  let low = Infinity;
  let high = -Infinity;
  for (const bar of bars) {
    low = Math.min(low, bar.low);
    high = Math.max(high, bar.high);
  }
  const size = Math.max(tick, (high - low) / rows);
  const count = Math.min(rows, Math.max(1, Math.ceil((high - low) / size)));
  const bins = Array.from({ length: count }, (_, i) => ({ low: low + i * size, up: 0, down: 0 }));
  const row = (price: number) => Math.max(0, Math.min(count - 1, Math.floor((price - low) / size)));
  for (const bar of bars) {
    if (!countVisits && !(bar.volume > 0)) continue;
    const span = bar.high - bar.low;
    const side = bar.close >= bar.open ? "up" : "down";
    for (let i = row(bar.low); i <= row(bar.high); i++) {
      const bin = bins[i];
      const overlap = Math.min(bin.low + size, bar.high) - Math.max(bin.low, bar.low);
      if (countVisits) bin[side] += Number(span === 0 || overlap > 0);
      else bin[side] += span > 0 ? bar.volume * Math.max(0, overlap) / span : bar.volume;
    }
  }
  const totals = bins.map(bin => bin.up + bin.down);
  const max = Math.max(...totals);
  if (!max) return null;
  const poc = totals.indexOf(max);
  let lo = poc;
  let hi = poc;
  let covered = max;
  const goal = totals.reduce((sum, v) => sum + v, 0) * 0.7;
  while (covered < goal && (lo > 0 || hi < count - 1)) {
    if ((totals[lo - 1] ?? -1) > (totals[hi + 1] ?? -1)) covered += totals[--lo];
    else covered += totals[++hi];
  }
  return { bins, size, max, poc, lo, hi };
}
