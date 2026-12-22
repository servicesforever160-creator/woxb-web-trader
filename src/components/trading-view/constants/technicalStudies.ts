import type { ChartCandle } from "../types/chart";
import { change, cumulative, deviation, ema, mean, ratio, rma, rolling, sma, sum, wma } from "../utils/indicatorMath";
import { bollingerBands, closePrices, directionalMovement, doubleSmooth, highest, linearRegression, lowest, midpointPrices, percentageChange, relativeStrength, trueRange, typicalPrices } from "../utils/indicatorStudies";
import { BLUE, GREEN, ORANGE, PURPLE, RED, histogram, line, oscillator, study } from "../utils/indicatorPlots";

type Bars = ChartCandle[];
const volumes = (bars: Bars) => bars.map(b => b.volume);
const ranges = (bars: Bars) => bars.map(b => b.high - b.low);
const difference = (a: number[], b: number[]) => a.map((v, i) => v - b[i]);
const ratioSeries = (a: number[], b: number[]) => a.map((v, i) => ratio(v, b[i]));
const percent = (a: number[], b: number[]) => a.map((v, i) => 100 * ratio(v, b[i]));
const swma = (a: number[]) => rolling(a, 4, ([a, b, c, d]) => (a + 2 * b + 2 * c + d) / 6);
const rank = (a: number[], period: number) => rolling(a, period + 1, w =>
  100 * w.filter(v => v < w[period]).length / period);

function signalPair(label: string, values: number[], length = 9) {
  const signal = ema(values, length);
  return [histogram("Difference", difference(values, signal)), line(label, values), line("Signal", signal, ORANGE)];
}

function percentOscillator(values: number[]) {
  const slow = ema(values, 26);
  return percent(difference(ema(values, 12), slow), slow);
}

function correlationWithTime(values: number[]) {
  const center = (values.length - 1) / 2;
  const avg = mean(values);
  const covariance = sum(values.map((v, i) => (i - center) * (v - avg))) / values.length;
  return ratio(covariance, Math.sqrt((values.length ** 2 - 1) / 12) * deviation(values));
}

function rci(values: number[], length: number) {
  return rolling(values, length, w => {
    const sorted = [...w].sort((a, b) => a - b);
    const ranks = new Map<number, number>();
    for (let i = 0; i < sorted.length;) {
      let end = i + 1;
      while (sorted[end] === sorted[i]) end++;
      ranks.set(sorted[i], (i + end - 1) / 2);
      i = end;
    }
    return 100 * correlationWithTime(w.map(v => ranks.get(v)!));
  });
}

function ergodic(bars: Bars) {
  const delta = change(closePrices(bars));
  return ratioSeries(doubleSmooth(delta, 20, 5), doubleSmooth(delta.map(Math.abs), 20, 5));
}

function smi(bars: Bars, n: number) {
  const hi = highest(bars, n), lo = lowest(bars, n);
  const relative = bars.map((b, i) => b.close - (hi[i] + lo[i]) / 2);
  return percent(doubleSmooth(relative, 3, 3), doubleSmooth(difference(hi, lo), 3, 3)).map(v => v * 2);
}

function kst(values: number[], components: number[][]) {
  const waves = components.map(([lag, length]) => sma(percentageChange(values, lag), length));
  return values.map((_, i) => sum(waves.map((wave, j) => wave[i] * (j % 4 + 1))));
}
const shortWaves = [[10, 10], [15, 10], [20, 10], [30, 15]];

function signedVolume(bars: Bars) {
  let direction = 0;
  return bars.map((b, i) => {
    direction = Math.sign(b.close - b.open || b.close - (bars[i - 1]?.close ?? b.open)) || direction;
    return direction * b.volume;
  });
}

function dayRange(bars: Bars, n: number) {
  const completed: number[] = [];
  let day = -1, high = -Infinity, low = Infinity, result = NaN;
  return bars.map(b => {
    const key = Math.floor(b.time / 86400);
    if (day !== key) {
      if (day !== -1) completed.push(high - low);
      day = key;
      high = b.high;
      low = b.low;
      if (completed.length >= n) result = mean(completed.slice(-n));
    }
    high = Math.max(high, b.high);
    low = Math.min(low, b.low);
    return result;
  });
}

export const technicalStudies = {
  slope: oscillator("Linear Regression Slope", (bars, n) => {
    const prices = closePrices(bars);
    return difference(linearRegression(prices, n), sma(prices, n)).map(v => 2 * v / (n - 1));
  }, 14, [0]),
  forecast: oscillator("Chande Forecast Oscillator (CFO)", (bars, n) => {
    const prices = closePrices(bars);
    return percent(difference(prices, linearRegression(prices, n)), prices);
  }, 14, [0]),
  chaikinVolatility: oscillator("Chaikin Volatility", (bars, n) =>
    percentageChange(ema(ranges(bars), n), 10), 10, [0]),
  facilitation: oscillator("Market Facilitation Index (BW MFI)", bars => ratioSeries(ranges(bars), volumes(bars))),
  priceVolumeCorrelation: oscillator("Correlation Coefficient · Price and Volume", (bars, n) => {
    const prices = closePrices(bars), volume = volumes(bars);
    const a = sma(prices, n), b = sma(volume, n);
    const x = rolling(prices, n, deviation), y = rolling(volume, n, deviation);
    return sma(prices.map((p, i) => p * volume[i]), n).map((v, i) =>
      Math.min(1, Math.max(-1, ratio(v - a[i] * b[i], x[i] * y[i]))));
  }, 20, [0]),
  squeeze: study("Squeeze Momentum", "pane", (bars, n) => {
    const prices = closePrices(bars);
    const high = highest(bars, n), low = lowest(bars, n);
    const bands = bollingerBands(prices, n), range = sma(trueRange(bars), n);
    const values = linearRegression(prices.map((p, i) => p - ((high[i] + low[i]) / 2 + bands.basis[i]) / 2), n);
    const colors = bands.upper.map((v, i) => v - bands.basis[i] < 1.5 * range[i] ? ORANGE : BLUE);
    return [histogram("Momentum", values), { ...line("Squeeze", bars.map(() => 0)), colors, kind: "points" }];
  }, 20),
  ratings: study("Technical Ratings · Woxb Composite", "pane", bars => {
    // Equal votes from six averages, RSI relative to 50 and the DMI spread.
    const prices = closePrices(bars);
    const averages = [10, 20, 50].flatMap(n => [sma(prices, n), ema(prices, n)]);
    const rsi = relativeStrength(prices, 14), { plus, minus } = directionalMovement(bars, 14);
    const scores = prices.map((p, i) => mean([
      ...averages.map(a => Math.sign(p - a[i])), Math.sign(rsi[i] - 50), Math.sign(plus[i] - minus[i]),
    ]));
    return [histogram("Composite", scores)];
  }, undefined, [-0.5, 0, 0.5]),
  adr: oscillator("Average Daily Range (ADR)", dayRange, 14),
  advanceDeclineBars: oscillator("Advance-Decline Ratio (Bars)", (bars, n) => {
    const changes = change(closePrices(bars));
    return rolling(changes, n, w => ratio(w.filter(v => v > 0).length, w.filter(v => v < 0).length));
  }, 14, [1]),
  bbTrend: study("BBTrend", "pane", bars => {
    const short = bollingerBands(closePrices(bars), 20), long = bollingerBands(closePrices(bars), 50);
    return [histogram("BBTrend", short.basis.map((b, i) =>
      100 * ratio(Math.abs(short.lower[i] - long.lower[i]) - Math.abs(short.upper[i] - long.upper[i]), b)))];
  }),
  chopZone: study("Chop Zone", "pane", bars => {
    const avg = ema(closePrices(bars), 34), hi = highest(bars, 30), lo = lowest(bars, 30);
    const colors = change(avg).map((v, i) => {
      const angle = Math.atan(ratio(25 * v, hi[i] - lo[i])) * 180 / Math.PI;
      if (angle >= 5) return GREEN;
      if (angle >= 1) return "#67c7b0";
      if (angle <= -5) return RED;
      return angle <= -1 ? "#f78776" : ORANGE;
    });
    return [{ ...histogram("Chop Zone", bars.map(() => 1)), colors }];
  }),
  connors: oscillator("Connors RSI (CRSI)", bars => {
    const prices = closePrices(bars);
    let run = 0;
    const streak = prices.map((v, i) => {
      const sign = i ? Math.sign(v - prices[i - 1]) : 0;
      run = sign === Math.sign(run) ? run + sign : sign;
      return run;
    });
    const strength = relativeStrength(prices, 3), duration = relativeStrength(streak, 2);
    return rank(percentageChange(prices, 1), 100).map((v, i) => (v + strength[i] + duration[i]) / 3);
  }, undefined, [10, 90]),
  dpo: oscillator("Detrended Price Oscillator (DPO)", (bars, n) => {
    const basis = sma(closePrices(bars), n);
    return bars.map((b, i) => b.close - basis[i - Math.floor(n / 2) - 1]);
  }, 21, [0]),
  fisher: study("Fisher Transform", "pane", (bars, n) => {
    const mid = midpointPrices(bars);
    let value = 0, prior = 0;
    const fisher = rolling(mid, n, w => {
      const low = Math.min(...w), span = Math.max(...w) - low;
      const position = span ? (w[n - 1] - low) / span - 0.5 : 0;
      value = Math.max(-0.999, Math.min(0.999, 0.66 * position + 0.67 * value));
      prior = Math.atanh(value) + prior * 0.5;
      return prior;
    });
    return [line("Fisher", fisher), line("Trigger", fisher.map((_, i) => fisher[i - 1] ?? NaN), ORANGE)];
  }, 9, [-1.5, 0, 1.5]),
  historicalVolatility: oscillator("Historical Volatility (HV)", (bars, n) => {
    const returns = change(closePrices(bars).map(Math.log));
    return rolling(returns, n, deviation).map(v => v * Math.sqrt(252) * 100);
  }, 10),
  klinger: study("Klinger Oscillator (KVO)", "pane", bars => {
    const direction = change(typicalPrices(bars));
    let trend = 0, total = 0, prior = 0;
    const force = bars.map((b, i) => {
      const sign = Math.sign(direction[i]) || trend, range = b.high - b.low;
      total = range + (sign === trend ? total : prior);
      trend = sign;
      prior = range;
      return total ? 100 * b.volume * sign * Math.abs(2 * (range / total - 1)) : 0;
    });
    return signalPair("KVO", difference(ema(force, 34), ema(force, 55)), 13);
  }),
  kst: study("Know Sure Thing (KST)", "pane", bars => {
    const values = kst(closePrices(bars), shortWaves);
    return [line("KST", values), line("Signal", sma(values, 9), ORANGE)];
  }),
  specialK: oscillator("Pring’s Special K", bars => kst(closePrices(bars), [
    ...shortWaves, [40, 50], [65, 65], [75, 75], [100, 100], [195, 130], [265, 130], [390, 130], [530, 195],
  ])),
  ppo: study("Percentage Price Oscillator (PPO)", "pane", bars => signalPair("PPO", percentOscillator(closePrices(bars)))),
  pvo: study("Percentage Volume Oscillator (PVO)", "pane", bars => signalPair("PVO", percentOscillator(volumes(bars)))),
  pmo: study("Price Momentum Oscillator (PMO)", "pane", bars => {
    const roc = percentageChange(closePrices(bars), 1);
    return signalPair("PMO", ema(ema(roc, 34).map(v => v * 10), 19));
  }),
  rci: oscillator("Rank Correlation Index (RCI)", (bars, n) => rci(closePrices(bars), n), 9, [-80, 80]),
  rciRibbon: study("RCI Ribbon", "pane", bars => [10, 30, 50].map((n, i) =>
    line("RCI " + n, rci(closePrices(bars), n), [BLUE, ORANGE, PURPLE][i]))),
  vigor: study("Relative Vigor Index (RVGI)", "pane", (bars, n) => {
    const numerator = sma(swma(bars.map(b => b.close - b.open)), n);
    const denominator = sma(swma(ranges(bars)), n);
    const values = numerator.map((v, i) => ratio(v, denominator[i]));
    return [line("RVGI", values), line("Signal", swma(values), RED)];
  }, 10),
  relativeVolatility: oscillator("Relative Volatility Index (RVI)", (bars, n) => {
    const prices = closePrices(bars), delta = change(prices);
    const sd = rolling(prices, n, deviation);
    const up = ema(sd.map((v, i) => delta[i] > 0 ? v : 0), 14);
    const down = ema(sd.map((v, i) => delta[i] < 0 ? v : 0), 14);
    return up.map((v, i) => 100 * ratio(v, v + down[i]));
  }, 10, [20, 80]),
  smi: study("Stochastic Momentum Index (SMI)", "pane", (bars, n) => {
    const values = smi(bars, n);
    return [line("SMI", values), line("Signal", ema(values, 3), ORANGE)];
  }, 10, [-40, 40]),
  smiErgodic: study("SMI Ergodic Indicator", "pane", bars => {
    const values = ergodic(bars);
    return [line("Ergodic", values), line("Signal", ema(values, 5), ORANGE)];
  }),
  smiOsc: study("SMI Ergodic Oscillator", "pane", bars => {
    const values = ergodic(bars);
    return [histogram("Oscillator", difference(values, ema(values, 5)))];
  }),
  trendStrength: oscillator("Trend Strength Index", (bars, n) => rolling(closePrices(bars), n, correlationWithTime), 14, [0]),
  ultimate: oscillator("Ultimate Oscillator (UO)", bars => {
    const pressure = bars.map((b, i) => b.close - Math.min(b.low, bars[i - 1]?.close ?? b.low));
    const tr = trueRange(bars);
    const parts = [7, 14, 28].map(n => {
      const total = rolling(tr, n, sum);
      return rolling(pressure, n, sum).map((v, i) => ratio(v, total[i]));
    });
    return bars.map((_, i) => 100 * (4 * parts[0][i] + 2 * parts[1][i] + parts[2][i]) / 7);
  }, undefined, [30, 70]),
  vortex: study("Vortex Indicator (VI)", "pane", (bars, n) => {
    const tr = rolling(trueRange(bars), n, sum);
    const component = (positive: boolean) => rolling(bars.map((b, i) => i === 0 ? NaN : Math.abs(positive
      ? b.high - bars[i - 1].low : b.low - bars[i - 1].high)), n, sum).map((v, i) => ratio(v, tr[i]));
    return [line("VI+", component(true)), line("VI−", component(false), RED)];
  }, 14),
  woodies: study("Woodies CCI", "pane", bars => [14, 6].map(n => line("CCI " + n, rolling(typicalPrices(bars), n, w => {
    const m = mean(w);
    return ratio(w[n - 1] - m, 0.015 * mean(w.map(v => Math.abs(v - m))));
  }), n === 14 ? BLUE : ORANGE)), undefined, [-100, 0, 100]),
  volume24h: study("24-hour Volume", "pane", bars => {
    let total = 0, start = 0;
    const values = bars.map((b, i) => {
      total += b.volume;
      while (start < i && bars[start].time <= b.time - 86400) total -= bars[start++].volume;
      return Math.max(0, total);
    });
    return [{ title: "24H vol", kind: "histogram", color: BLUE, values }];
  }),
  netVolume: study("Net Volume", "pane", bars => [histogram("Net Volume", signedVolume(bars))]),
  upDownVolume: study("Up/Down Volume by Candle", "pane", bars => {
    const net = signedVolume(bars);
    return [histogram("Up", net.map(v => Math.max(v, 0))), histogram("Down", net.map(v => Math.min(v, 0)))];
  }),
  volumeDelta: study("Volume Delta · Candle Estimate", "pane", bars =>
    [histogram("Volume delta", signedVolume(bars))]),
  cumulativeDelta: oscillator("Cumulative Volume Delta · Candle Estimate", bars => cumulative(signedVolume(bars))),
  relativeVolume: oscillator("Relative Volume (RVOL)", (bars, n) => ratioSeries(volumes(bars), sma(volumes(bars), n)), 20, [1]),
  relativeVolumeTime: oscillator("Relative Volume at Time (UTC)", (bars, n) => {
    const buckets = new Map<number, number[]>();
    return bars.map(b => {
      const slot = Math.floor(b.time % 86400);
      const prior = buckets.get(slot) ?? [];
      const result = prior.length ? ratio(b.volume, mean(prior)) : NaN;
      prior.push(b.volume);
      if (prior.length > n) prior.shift();
      buckets.set(slot, prior);
      return result;
    });
  }, 10, [1]),
  volumeRoc: oscillator("Volume Rate of Change (VROC)", (bars, n) => percentageChange(volumes(bars), n), 14, [0]),
  volumeMA: oscillator("Volume Moving Average", (bars, n) => sma(volumes(bars), n), 20),
  standardDeviation: oscillator("Standard Deviation", (bars, n) => rolling(closePrices(bars), n, deviation), 20),
  variance: oscillator("Variance", (bars, n) => rolling(closePrices(bars), n, v => deviation(v) ** 2), 20),
  zScore: oscillator("Z-Score", (bars, n) => rolling(closePrices(bars), n, w => ratio(w[n - 1] - mean(w), deviation(w))), 20, [0]),
  normalizedAtr: oscillator("Normalized Average True Range (NATR)", (bars, n) => percent(rma(trueRange(bars), n), closePrices(bars)), 14),
  tr: oscillator("True Range (TR)", trueRange),
  adxr: oscillator("Average Directional Movement Rating (ADXR)", (bars, n) => {
    const { adx } = directionalMovement(bars, n);
    return adx.map((v, i) => (v + adx[i - n]) / 2);
  }, 14),
  efficiency: oscillator("Kaufman Efficiency Ratio", (bars, n) => {
    const prices = closePrices(bars), distance = rolling(change(prices).map(Math.abs), n, sum);
    return change(prices, n).map((v, i) => ratio(Math.abs(v), distance[i]));
  }, 10),
  acceleration: study("Accelerator Oscillator (AC)", "pane", bars => {
    const mid = midpointPrices(bars);
    const ao = difference(sma(mid, 5), sma(mid, 34));
    return [histogram("AC", difference(ao, sma(ao, 5)))];
  }),
  absolutePrice: oscillator("Absolute Price Oscillator (APO)", bars => difference(ema(closePrices(bars), 12), ema(closePrices(bars), 26))),
  weightedRoc: oscillator("Weighted Rate of Change", (bars, n) => wma(percentageChange(closePrices(bars), n), n), 10),
};
