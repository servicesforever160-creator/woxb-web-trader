import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";

// The app's bundler resolves extensionless imports. Use the same source files with Node's TS loader.
const hook = registerHooks({
  resolve(specifier, context, next) {
    if (specifier.startsWith(".") && !specifier.endsWith(".ts")) return next(specifier + ".ts", context);
    return next(specifier, context);
  },
});
const { INDICATORS } = await import("../src/components/trading-view/constants/indicators.ts");
const { historyNeeded } = await import("../src/components/trading-view/utils/indicatorHistory.ts");
const { volumePlot } = await import("../src/components/trading-view/utils/volume24h.ts");
const { applyMarketTick, mergeLiveCandles } = await import("../src/components/trading-view/utils/liveCandles.ts");
hook.deregister();

const bars = Array.from({ length: 100 }, (_, i) => Object.freeze({
  open: i + 1, high: i + 2.5, low: i + 0.5, close: i + 2, volume: 100, time: i * 3600,
}));

test("every study keeps a stable plot count and one value per bar during loading and updates", () => {
  const labels = new Set();
  const flat = bars.map(b => Object.freeze({ ...b, open: 1, high: 1, low: 1, close: 1, volume: 0 }));
  for (const [id, study] of Object.entries(INDICATORS)) {
    assert.ok(!labels.has(study.label), study.label);
    labels.add(study.label);
    const count = study.calculate([], study.period ?? 0).length;
    assert.ok(count > 0, id);
    for (const input of [bars.slice(0, 1), flat, bars]) {
      const plots = study.calculate(input, study.period ?? 0);
      assert.equal(plots.length, count, id);
      for (const plot of plots) {
        assert.equal(plot.values.length, input.length, id);
        for (const value of plot.values) assert.ok(Number.isFinite(value) || Number.isNaN(value), id);
      }
    }
  }
});

test("linear prices and constant volume give known indicator values", () => {
  const expected = { sma: 91.5, atr: 2, rsi: 100, slope: 1, trendStrength: 1, rci: 100,
    volume24h: 2400, relativeVolume: 1, efficiency: 1 };
  for (const [key, target] of Object.entries(expected)) {
    const study = INDICATORS[key];
    const value = study.calculate(bars, study.period)[0].values.at(-1);
    assert.ok(Math.abs(value - target) < 1e-8, key + " returned " + value);
  }
});

test("a pattern can match its first complete candle sequence", () => {
  const candles = [{ open: 9, close: 7, high: 10, low: 6 }, { open: 6, close: 10, high: 11, low: 5 }];
  assert.deepEqual(INDICATORS.bullEngulf.calculate(candles, 0)[0].values, [NaN, 5]);
  assert.deepEqual(INDICATORS.bearEngulf.calculate(candles, 0)[0].values, [NaN, NaN]);
  assert.equal(INDICATORS.doji.calculate([{ open: 50, close: 50, high: 51, low: 49 }], 0)[0].values[0], 49);
});

test("24H volume uses blue columns, expires the exact 24-hour boundary and resets after a market break", () => {
  const data = [0, 300, 86400, 3 * 86400].map((time, i) => ({ ...bars[i], time, volume: 10 + i }));
  const [plot] = INDICATORS.volume24h.calculate(data, 0);
  assert.equal(plot.kind, "histogram");
  assert.equal(plot.color, "#2962ff");
  assert.equal(plot.title, "24H vol");
  assert.deepEqual(plot.values, [10, 21, 23, 13]);
});

test("24H volume uses minute history when needed, without reading the next chart bucket or mixing units", () => {
  const date = seconds => new Date(seconds * 1000).toISOString();
  const chart = [0, 300, 600].map(time => ({ ...bars[0], time, date: date(time), volume: 0, tickCount: 4 }));
  const minutes = [0, 60, 240, 300].map(time => ({ ...bars[0], date: date(time), volume: 15 }));
  assert.deepEqual(volumePlot(chart, chart, 300, minutes).values, [45, 60, NaN]);
  const reported = chart.map(b => ({ ...b, volume: 30 }));
  assert.deepEqual(volumePlot(reported, chart, 300, minutes).values, [30, 60, 90]);
  assert.deepEqual(volumePlot(chart, chart, 300, []).values, [4, 8, 12]);
});

test("24H volume identifies observed ticks and leaves unobserved history blank", (t) => {
  t.mock.method(console, "log", () => {});
  const chart = [300, 600, 900].map(time => ({ ...bars[0], time, date: new Date(time * 1000).toISOString(), volume: 0 }));
  const history = chart.slice(0, 2);
  const empty = volumePlot(history, chart, 300, []);
  assert.match(empty.title, /Waiting/);
  assert.ok(empty.values.every(Number.isNaN));
  const live = [600, 610, 900].reduce((data, timestamp) =>
    applyMarketTick(data, { symbol: "XAU/USD", price: 3650, timestamp }, 300), []);
  const merged = mergeLiveCandles(history, live);
  assert.ok(merged.every(c => c.volume === 0));
  const plot = volumePlot(merged, chart, 300, []);
  assert.match(plot.title, /Live ticks/);
  assert.deepEqual(plot.values, [NaN, 2, 3]);
});

test("daily levels use the prior UTC day and hidden studies request no extra history", () => {
  const [high, low, close] = INDICATORS.previousDay.calculate(bars, 0);
  assert.ok(Number.isNaN(high.values[23]));
  assert.deepEqual([high, low, close].map(plot => plot.values[24]), [25.5, 0.5, 25]);
  const indicators = ["previousDay", "specialK"];
  assert.equal(historyNeeded({ indicators }, 300).daily, true);
  assert.deepEqual(historyNeeded({ indicators, hiddenIndicators: indicators }, 300), { daily: false, count: 0 });
});

test("24H volume keeps a day of five-minute updates and hiding it does not drop the plotted history", t => {
  t.mock.method(console, "log", () => {});
  const settings = { indicators: ["volume24h"] };
  const { count } = historyNeeded(settings, 300);
  assert.equal(count, 388);
  let live = [];
  const push = (i, retain) => applyMarketTick(live, { symbol: "XAU/USD", price: 3600, timestamp: i * 300 }, 300, retain);
  for (let i = 1; i <= 400; i++) live = push(i, count);
  assert.equal(live.length, count);
  const next = push(401, 100);
  assert.equal(next.length, count);
  assert.equal(next[0].date, live[1].date);
  assert.equal(historyNeeded({ ...settings, hiddenIndicators: ["volume24h"] }, 300).count, 0);
});

test("volume profile conserves volume and puts the POC inside its value area", () => {
  const { profile } = INDICATORS.fixedProfile.calculate(bars, 50)[0];
  assert.ok(profile.lo <= profile.poc && profile.poc <= profile.hi);
  const total = profile.bins.reduce((n, bin) => n + bin.up + bin.down, 0);
  assert.ok(Math.abs(total - 5000) < 1e-6);
});

const gapBars = [
  [10, 11, 9, 10], [10, 16, 10, 15], [15, 20, 14, 19], [19, 22, 18, 21],
  [21, 21, 10, 17], [17, 18, 13, 14], [14, 16, 9, 10],
].map(([open, high, low, close], time) => ({ open, high, low, close, time, volume: 10 }));

test("FVG draws consecutive boxes separately and ignores wicks through their far side", () => {
  const fvg = INDICATORS.fvg;
  assert.deepEqual(fvg.calculate(gapBars.slice(0, 5), fvg.period)[0].gaps, [
    { from: 0, to: 22, low: 11, high: 14, bullish: true },
    { from: 1, to: 23, low: 16, high: 18, bullish: true },
  ]);
  assert.deepEqual(fvg.calculate(gapBars.slice(0, 6), 7)[0].gaps, [
    { from: 0, to: 9, low: 11, high: 14, bullish: true },
  ]);
  assert.deepEqual(fvg.calculate(gapBars, 20)[0].gaps, []);
});

test("bearish FVG keeps the original wick bounds and clears on a close above them", () => {
  const falling = gapBars.map(b => ({ ...b, open: 30 - b.open, close: 30 - b.close, low: 30 - b.high, high: 30 - b.low }));
  assert.deepEqual(INDICATORS.fvg.calculate(falling.slice(0, 6), 0)[0].gaps, [
    { from: 0, to: 2, low: 16, high: 19, bullish: false },
  ]);
  assert.deepEqual(INDICATORS.fvg.calculate(falling, 20)[0].gaps, []);
});
