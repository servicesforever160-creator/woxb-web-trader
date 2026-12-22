import type { ChartCandle } from "../types/chart";
import { fairValueGap, GAP_EXTENSION } from "../utils/fairValueGap";
import { change, ema, mean, ratio, rma, rolling, sma, sum } from "../utils/indicatorMath";
import { bollingerBands, closePrices, highest, linearRegression, lowest, midpointPrices, relativeStrength, trueRange, typicalPrices } from "../utils/indicatorStudies";
import { BLUE, GREEN, ORANGE, PURPLE, RED, bandPlots, dots, line, priceAverage, study } from "../utils/indicatorPlots";

type Bars = ChartCandle[];
const palette = [BLUE, ORANGE, GREEN, RED, PURPLE, "#00838f", "#8d6e63"];
const shift = (a: number[], n: number) => a.map((_, i) => a[i - n] ?? NaN);
const midpoint = (bars: Bars, n: number) => {
  const lo = lowest(bars, n);
  return highest(bars, n).map((v, i) => (v + lo[i]) / 2);
};

function cross(label: string, fast: number, slow: number, average: typeof sma) {
  const definition = study(label, "price", bars => {
    const a = average(closePrices(bars), fast), b = average(closePrices(bars), slow);
    return [line("Fast " + fast, a), line("Slow " + slow, b, ORANGE),
      dots("Cross", a.map((v, i) => (v - b[i]) * (a[i - 1] - b[i - 1]) <= 0 && v !== b[i] ? v : NaN), PURPLE)];
  });
  return { ...definition, crossPeriods: [fast, slow] };
}

function dailyLevels(label: string, levels: (high: number, low: number, close: number) => number[], titles: string[]) {
  return study(label, "price", bars => {
    let day = -1, high = -Infinity, low = Infinity, close = NaN;
    let current: number[] = [];
    const data = bars.map(bar => {
      const key = Math.floor(bar.time / 86400);
      if (day !== key) {
        if (day !== -1) current = levels(high, low, close);
        high = bar.high;
        low = bar.low;
        day = key;
      }
      high = Math.max(bar.high, high);
      low = Math.min(bar.low, low);
      close = bar.close;
      return current;
    });
    return titles.map((title, i) => line(title, data.map(row => row[i] ?? NaN), palette[i % palette.length]));
  });
}

type Swing = { index: number; price: number; high: boolean };

function pivots(bars: Bars, n: number) {
  const result: Swing[] = [];
  for (let i = n; i + n < bars.length; i++) {
    let high = true, low = true;
    for (let j = 1; j <= n && (high || low); j++) {
      high &&= bars[i].high >= bars[i - j].high && bars[i].high > bars[i + j].high;
      low &&= bars[i].low <= bars[i - j].low && bars[i].low < bars[i + j].low;
    }
    if (high) result.push({ index: i, high, price: bars[i].high });
    if (low && !high) result.push({ index: i, high: false, price: bars[i].low });
  }
  return result;
}

function turns(bars: Bars, n: number) {
  const swings: Swing[] = [];
  for (const p of pivots(bars, n)) {
    const last = swings.at(-1);
    if (!last || last.high !== p.high) swings.push(p);
    else if (p.high ? p.price > last.price : p.price < last.price) swings[swings.length - 1] = p;
  }
  return swings;
}

function pivotMarkers(label: string, period: number) {
  return study(label, "price", (bars, n) => {
    const highs = bars.map(() => NaN), lows = bars.map(() => NaN);
    for (const p of pivots(bars, n)) (p.high ? highs : lows)[p.index] = p.price;
    return [dots("High", highs, RED), dots("Low", lows, GREEN)];
  }, period);
}

function ray(bars: Bars, anchor?: Swing, slope = 0) {
  return bars.map((_, i) => anchor && i >= anchor.index ? anchor.price + (i - anchor.index) * slope : NaN);
}

function fib(extension: boolean) {
  return study(extension ? "Auto Fib Extension" : "Auto Fib Retracement", "price", (bars, n) => {
    const [a, b, c] = turns(bars, n).slice(extension ? -3 : -2);
    const base = extension ? c : b;
    const span = a && b ? (b.price - a.price) * (extension ? 1 : -1) : NaN;
    const levels = extension ? [0, 0.618, 1, 1.272, 1.618, 2, 2.618] : [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1];
    return levels.map((level, i) => line("Fib " + level, ray(bars, base).map(v => v + span * level), palette[i]));
  }, 5);
}

function anchoredVwap(bars: Bars, start: number) {
  let value = 0, volume = 0;
  return typicalPrices(bars).map((p, i) => {
    if (i < start || start < 0) return NaN;
    value += p * bars[i].volume;
    volume += bars[i].volume;
    return ratio(value, volume);
  });
}

function ribbon(label: string, periods: number[], average: typeof sma) {
  return study(label, "price", bars => periods.map((n, i) =>
    line("MA " + n, average(closePrices(bars), n), palette[i % palette.length])));
}

export const overlayStudies = {
  divergence: study("RSI Divergence", "price", (bars, n) => {
    const values = relativeStrength(closePrices(bars), n);
    const points = pivots(bars, 5);
    return [true, false].map(high => {
      const matches = bars.map(() => NaN);
      let prior: Swing | undefined;
      for (const p of points) {
        if (p.high !== high) continue;
        if (prior && (high ? p.price > prior.price && values[p.index] < values[prior.index]
          : p.price < prior.price && values[p.index] > values[prior.index])) matches[p.index] = p.price;
        prior = p;
      }
      return dots(high ? "Bearish" : "Bullish", matches, high ? RED : GREEN);
    });
  }, 14),
  bollingerBreak: study("Bollinger Band Breakouts", "price", (bars, n) => {
    const { upper, lower } = bollingerBands(closePrices(bars), n);
    return [dots("Above", bars.map((b, i) => b.close > upper[i] ? b.high : NaN), GREEN),
      dots("Below", bars.map((b, i) => b.close < lower[i] ? b.low : NaN), RED)];
  }, 20),
  sessionRange: study("Trading Sessions · UTC High and Low", "price", bars => {
    // Fixed UTC blocks, beginning at 00:00, 08:00 and 16:00.
    let session = -1, high = -Infinity, low = Infinity;
    const highs = bars.map(() => NaN), lows = bars.map(() => NaN);
    bars.forEach((b, i) => {
      const key = Math.floor(b.time / 28800);
      if (session !== key) { session = key; high = b.high; low = b.low; }
      highs[i] = high = Math.max(high, b.high);
      lows[i] = low = Math.min(low, b.low);
    });
    return [line("Session high", highs), line("Session low", lows, ORANGE)];
  }),
  openingRange: study("Opening Range · First UTC Hour", "price", bars => {
    const highs = bars.map(() => NaN), lows = bars.map(() => NaN);
    let day = -1, high = -Infinity, low = Infinity;
    bars.forEach((b, i) => {
      const key = Math.floor(b.time / 86400);
      if (day !== key) { day = key; high = -Infinity; low = Infinity; }
      if (b.time % 86400 < 3600) {
        high = Math.max(high, b.high);
        low = Math.min(low, b.low);
      } else if (Number.isFinite(high)) {
        highs[i] = high;
        lows[i] = low;
      }
    });
    return [line("Opening high", highs), line("Opening low", lows, ORANGE)];
  }),
  fvg: study("Fair Value Gap (FVG)", "price", fairValueGap, GAP_EXTENSION),
  autoFib: fib(false),
  autoFibExtension: fib(true),
  autoKeys: study("Auto Key Levels", "price", (bars, n) => {
    const points = turns(bars, n).reverse();
    return Array.from({ length: 5 }, (_, i) => line("Level " + (i + 1), ray(bars, points[i]), palette[i]));
  }, 5),
  autoTrend: study("Auto Trendlines", "price", (bars, n) => {
    const points = pivots(bars, n);
    return [true, false].map(high => {
      const [a, b] = points.filter(p => p.high === high).slice(-2);
      const slope = a && b ? (b.price - a.price) / (b.index - a.index) : NaN;
      return line(high ? "Resistance" : "Support", ray(bars, a, slope), high ? RED : GREEN);
    });
  }, 5),
  pitchfork: study("Auto Pitchfork", "price", (bars, n) => {
    const [a, b, c] = turns(bars, n).slice(-3);
    const slope = c ? (b.price + c.price - 2 * a.price) / (b.index + c.index - 2 * a.index) : NaN;
    return [a, b, c].map((p, i) => line(["Median", "Rail A", "Rail B"][i], ray(bars, p, slope), palette[i]));
  }, 5),
  pivots: pivotMarkers("Pivot Points High Low", 5),
  fractals: pivotMarkers("Williams Fractals", 2),
  zigzag: study("Zig Zag", "price", (bars, n) => {
    const points = turns(bars, n);
    const path = bars.map(() => NaN);
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1], b = points[i];
      for (let j = a.index; j <= b.index; j++) path[j] = a.price + (b.price - a.price) * (j - a.index) / (b.index - a.index);
    }
    return [line("Zig Zag", path)];
  }, 5),
  standardPivots: dailyLevels("Pivot Points Standard", (h, l, c) => {
    const p = (h + l + c) / 3;
    return [p, 2 * p - l, 2 * p - h, p + h - l, p - h + l, h + 2 * (p - l), l - 2 * (h - p)];
  }, ["Pivot", "R1", "S1", "R2", "S2", "R3", "S3"]),
  fibPivots: dailyLevels("Fibonacci Pivot Points", (h, l, c) =>
    [0, .382, -.382, .618, -.618, 1, -1].map(r => (h + l + c) / 3 + (h - l) * r),
  ["Pivot", "R1", "S1", "R2", "S2", "R3", "S3"]),
  camarilla: dailyLevels("Camarilla Pivot Points", (h, l, c) =>
    [12, -12, 6, -6, 4, -4, 2, -2].map(r => c + 1.1 * (h - l) / r), ["R1", "S1", "R2", "S2", "R3", "S3", "R4", "S4"]),
  cpr: dailyLevels("Central Pivot Range (CPR)", (h, l, c) => {
    const p = (h + l + c) / 3, m = (h + l) / 2;
    return [p, m, 2 * p - m];
  }, ["Pivot", "BC", "TC"]),
  previousDay: dailyLevels("Previous Day High, Low and Close", (h, l, c) => [h, l, c], ["PDH", "PDL", "PDC"]),
  ichimoku: study("Ichimoku Cloud", "price", bars => {
    const fast = midpoint(bars, 9), base = midpoint(bars, 26);
    return [line("Tenkan", fast), line("Kijun", base, RED),
      line("Span A", shift(fast.map((v, i) => (v + base[i]) / 2), 25), GREEN),
      line("Span B", shift(midpoint(bars, 52), 25), ORANGE),
      line("Chikou", shift(closePrices(bars), -25), PURPLE)];
  }),
  alligator: study("Williams Alligator", "price", bars => {
    const values = midpointPrices(bars);
    return [line("Jaw", shift(rma(values, 13), 8)), line("Teeth", shift(rma(values, 8), 5), RED),
      line("Lips", shift(rma(values, 5), 3), GREEN)];
  }),
  chandeKroll: study("Chande Kroll Stop", "price", (bars, n) => {
    const atr = rma(trueRange(bars), n);
    const long = highest(bars, n).map((v, i) => v - atr[i]);
    const short = lowest(bars, n).map((v, i) => v + atr[i]);
    return [line("Long stop", rolling(long, 9, w => Math.max(...w)), GREEN),
      line("Short stop", rolling(short, 9, w => Math.min(...w)), RED)];
  }, 10),
  chandelier: study("Chandelier Exit", "price", (bars, n) => {
    const atr = rma(trueRange(bars), n);
    return [line("Long exit", highest(bars, n).map((v, i) => v - 3 * atr[i]), GREEN),
      line("Short exit", lowest(bars, n).map((v, i) => v + 3 * atr[i]), RED)];
  }, 22),
  volatilityStop: study("Volatility Stop", "price", (bars, n) => {
    const atr = rma(trueRange(bars), n), colors: string[] = [];
    let up = true, stop = NaN, extreme = NaN;
    const values = bars.map(({ close }, i) => {
      if (!Number.isFinite(atr[i])) return NaN;
      const offset = 2 * atr[i];
      if (!Number.isFinite(stop)) { extreme = close; stop = close - offset; }
      extreme = up ? Math.max(extreme, close) : Math.min(extreme, close);
      stop = up ? Math.max(stop, extreme - offset) : Math.min(stop, extreme + offset);
      if (up ? close < stop : close > stop) {
        up = !up;
        extreme = close;
        stop = close + (up ? -offset : offset);
      }
      colors[i] = up ? GREEN : RED;
      return stop;
    });
    return [{ ...dots("Stop", values), colors }];
  }, 20),
  regression: study("Linear Regression Channel", "price", (bars, n) => {
    const prices = closePrices(bars).slice(-n);
    const start = bars.length - n;
    const end = linearRegression(prices, n).at(-1) ?? NaN;
    const slope = 2 * (end - mean(prices)) / (n - 1);
    const basis = bars.map((_, i) => i < start ? NaN : end + (i - bars.length + 1) * slope);
    const width = 2 * Math.sqrt(mean(prices.map((p, i) => (p - basis[start + i]) ** 2)));
    return bandPlots(basis.map(v => v + width), basis, basis.map(v => v - width));
  }, 100),
  twap: study("Time Weighted Average Price (TWAP)", "price", bars => {
    let day = -1, total = 0, count = 0;
    return [line("TWAP", typicalPrices(bars).map((v, i) => {
      const key = Math.floor(bars[i].time / 86400);
      if (day !== key) { day = key; total = count = 0; }
      total += v;
      return total / ++count;
    }))];
  }),
  autoVwap: study("VWAP Auto Anchored · Last Swing", "price", (bars, n) =>
    [line("Auto VWAP", anchoredVwap(bars, turns(bars, n).at(-1)?.index ?? -1))], 5),
  maRibbon: ribbon("Moving Average Ribbon", [20, 50, 100, 200], sma),
  emaRibbon: ribbon("EMA Ribbon", [8, 13, 21, 34, 55, 89], ema),
  guppy: ribbon("Guppy Multiple Moving Average (GMMA)", [3, 5, 8, 10, 12, 15, 30, 35, 40, 45, 50, 60], ema),
  maCross: cross("Moving Average Crossover (MA Cross)", 9, 21, sma),
  emaCross: cross("EMA Cross", 9, 26, ema),
  goldenCross: cross("Golden Cross / Death Cross", 50, 200, sma),
  median: priceAverage("Median", 10, (a, n) => rolling(a, n, w => {
    w.sort((a, b) => a - b);
    return (w[Math.floor((n - 1) / 2)] + w[Math.floor(n / 2)]) / 2;
  })),
  triangular: priceAverage("Triangular Moving Average (TRIMA)", 20, (a, n) => sma(sma(a, Math.ceil(n / 2)), Math.floor(n / 2) + 1)),
  zlema: priceAverage("Zero Lag Exponential Moving Average (ZLEMA)", 20, (a, n) => {
    const lag = change(a, Math.floor((n - 1) / 2));
    return ema(a.map((v, i) => v + lag[i]), n);
  }),
  swma: study("Symmetrically Weighted Moving Average", "price", bars =>
    [line("SWMA", rolling(closePrices(bars), 4, ([a,b,c,d]) => (a + 2*b + 2*c + d) / 6))]),
  vidya: priceAverage("Variable Index Dynamic Average (VIDYA)", 14, (a, n) => {
    const direction = change(a, n), distance = rolling(change(a).map(Math.abs), n, sum);
    let avg = a[0];
    return a.map((v, i) => {
      const factor = distance[i] ? Math.abs(direction[i]) / distance[i] : 0;
      avg += 2 * factor * (v - avg) / (n + 1);
      return avg;
    });
  }),
  t3: priceAverage("Tillson T3", 5, (a, n) => {
    function gd(data: number[]) {
      const e = ema(data, n);
      const e2 = ema(e, n);
      return e.map((v, i) => 1.7 * v - .7 * e2[i]);
    }
    return gd(gd(gd(a)));
  }),
  typical: study("Typical Price (HLC3)", "price", bars => [line("HLC3", typicalPrices(bars))]),
  weightedClose: study("Weighted Close (HLCC4)", "price", bars => [line("HLCC4", bars.map(b => (b.high + b.low + b.close * 2) / 4))]),
  hl2: study("Median Price (HL2)", "price", bars => [line("HL2", midpointPrices(bars))]),
  ohlc4: study("Average Price (OHLC4)", "price", bars => [line("OHLC4", bars.map(b => (b.open + b.high + b.low + b.close) / 4))]),
};
