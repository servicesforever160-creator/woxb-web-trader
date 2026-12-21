import type { ChartCandle } from "../types/chart";
import { ema, sma } from "../utils/indicatorMath";
import { bollingerBands, closePrices, directionalMovement, highest, lowest, parabolicSar, relativeStrength, stochastic, supertrend } from "../utils/indicatorStudies";
import { dots, GREEN, ORANGE, RED, study } from "../utils/indicatorPlots";

type Bar = ChartCandle;
const up = (b: Bar) => b.close > b.open;
const down = (b: Bar) => b.close < b.open;
const body = (b: Bar) => Math.abs(b.open - b.close);
const top = (b: Bar) => Math.max(b.open, b.close);
const bottom = (b: Bar) => Math.min(b.open, b.close);
const midpoint = (b: Bar) => (b.open + b.close) / 2;
const range = (b: Bar) => b.high - b.low;
const upper = (b: Bar) => b.high - top(b);
const lower = (b: Bar) => bottom(b) - b.low;
const large = (b: Bar) => range(b) > 0 && body(b) >= range(b) * 0.6;
const doji = (b: Bar) => body(b) <= range(b) * 0.1;
const hammer = (b: Bar) => lower(b) >= 2 * body(b) && upper(b) <= 0.12 * range(b) && !doji(b);
const inverted = (b: Bar) => upper(b) >= 2 * body(b) && lower(b) <= 0.12 * range(b) && !doji(b);
const inside = (b: Bar, p: Bar) => top(b) < top(p) && bottom(b) > bottom(p);
const near = (x: number, y: number, b: Bar) => Math.abs(x - y) <= range(b) * 0.05;

function pattern(label: string, direction: number, test: (bar: Bar, prior: Bar, older: Bar, trend: number) => boolean, length = 3) {
  return study(label, "price", bars => {
    const values = bars.map((b, i) => {
      if (i + 1 < length || !range(b)) return NaN;
      const trend = i ? bars[i - 1].close - bars[Math.max(0, i - 6)].open : 0;
      return test(b, bars[i - 1], bars[i - 2], trend) ? (direction < 0 ? b.high : b.low) : NaN;
    });
    return [dots(label, values, direction > 0 ? GREEN : direction < 0 ? RED : ORANGE)];
  });
}

export const patternStudies = {
  doji: pattern("Doji", 0, doji, 1),
  dragonfly: pattern("Dragonfly Doji", 1, b => doji(b) && upper(b) <= range(b) * .1, 1),
  gravestone: pattern("Gravestone Doji", -1, b => doji(b) && lower(b) <= range(b) * .1, 1),
  longLegged: pattern("Long-Legged Doji", 0, b => doji(b) && Math.min(lower(b), upper(b)) > range(b) * .35, 1),
  hammer: pattern("Hammer", 1, (b, p, a, trend) => trend < 0 && hammer(b)),
  hangingMan: pattern("Hanging Man", -1, (b, p, a, trend) => trend > 0 && hammer(b)),
  shootingStar: pattern("Shooting Star", -1, (b, p, a, trend) => trend > 0 && inverted(b)),
  invertedHammer: pattern("Inverted Hammer", 1, (b, p, a, trend) => trend < 0 && inverted(b)),
  spinningTop: pattern("Spinning Top", 0, b => !doji(b) && Math.min(upper(b), lower(b)) > body(b), 1),
  bullMarubozu: pattern("Marubozu Bullish", 1, b => up(b) && body(b) > .95 * range(b), 1),
  bearMarubozu: pattern("Marubozu Bearish", -1, b => down(b) && body(b) > .95 * range(b), 1),
  bullEngulf: pattern("Engulfing Bullish", 1, (b, p) => up(b) && down(p) && b.open <= p.close && b.close > p.open, 2),
  bearEngulf: pattern("Engulfing Bearish", -1, (b, p) => down(b) && up(p) && b.open >= p.close && b.close < p.open, 2),
  bullHarami: pattern("Harami Bullish", 1, (b, p) => large(p) && down(p) && up(b) && inside(b, p), 2),
  bearHarami: pattern("Harami Bearish", -1, (b, p) => large(p) && up(p) && down(b) && inside(b, p), 2),
  haramiCross: pattern("Harami Cross", 0, (b, p) => large(p) && doji(b) && inside(b, p), 2),
  darkCloud: pattern("Dark Cloud Cover", -1, (b, p) => large(p) && up(p) && b.open >= p.close && b.close < midpoint(p) && b.close > p.open, 2),
  piercing: pattern("Piercing Line", 1, (b, p) => large(p) && down(p) && b.open <= p.close && b.close > midpoint(p) && b.close < p.open, 2),
  tweezerBottom: pattern("Tweezer Bottom", 1, (b, p) => down(p) && up(b) && near(b.low, p.low, b), 2),
  tweezerTop: pattern("Tweezer Top", -1, (b, p) => up(p) && down(b) && near(b.high, p.high, b), 2),
  morning: pattern("Morning Star", 1, (b, p, a) => large(a) && down(a) && body(p) < body(a) * .35 && top(p) < midpoint(a) && up(b) && b.close > midpoint(a)),
  evening: pattern("Evening Star", -1, (b, p, a) => large(a) && up(a) && body(p) < body(a) * .35 && bottom(p) > midpoint(a) && down(b) && b.close < midpoint(a)),
  morningDoji: pattern("Morning Doji Star", 1, (b, p, a) => large(a) && down(a) && doji(p) && top(p) < midpoint(a) && up(b) && b.close > midpoint(a)),
  eveningDoji: pattern("Evening Doji Star", -1, (b, p, a) => large(a) && up(a) && doji(p) && bottom(p) > midpoint(a) && down(b) && b.close < midpoint(a)),
  soldiers: pattern("Three White Soldiers", 1, (b, p, a) => [a,p,b].every(v => up(v) && large(v)) && a.close < p.close && p.close < b.close),
  crows: pattern("Three Black Crows", -1, (b, p, a) => [a,p,b].every(v => down(v) && large(v)) && a.close > p.close && p.close > b.close),
  insideUp: pattern("Three Inside Up", 1, (b, p, a) => down(a) && inside(p, a) && up(p) && b.close > a.open),
  insideDown: pattern("Three Inside Down", -1, (b, p, a) => up(a) && inside(p, a) && down(p) && b.close < a.open),
  outsideUp: pattern("Three Outside Up", 1, (b, p, a) => down(a) && up(p) && p.open <= a.close && p.close > a.open && b.close > p.close),
  outsideDown: pattern("Three Outside Down", -1, (b, p, a) => up(a) && down(p) && p.open >= a.close && p.close < a.open && b.close < p.close),
  risingWindow: pattern("Rising Window", 1, (b, p) => b.low > p.high, 2),
  fallingWindow: pattern("Falling Window", -1, (b, p) => b.high < p.low, 2),
  insideBar: pattern("Inside Bar", 0, (b, p) => b.high < p.high && b.low > p.low, 2),
  outsideBar: pattern("Outside Bar", 0, (b, p) => b.high > p.high && b.low < p.low, 2),
  bullFvg: pattern("Fair Value Gap Bullish (FVG)", 1, (b, p, a) => up(p) && b.low > a.high),
  bearFvg: pattern("Fair Value Gap Bearish (FVG)", -1, (b, p, a) => down(p) && b.high < a.low),
};

function signals(label: string, calculate: (bars: Bar[]) => number[]) {
  return study(label, "price", bars => {
    const flags = calculate(bars);
    return [dots(label + " ↑", bars.map((b, i) => flags[i] > 0 ? b.low : NaN), GREEN),
      dots(label + " ↓", bars.map((b, i) => flags[i] < 0 ? b.high : NaN), RED)];
  });
}

function crosses(a: number[], b: number[]) {
  return a.map((v, i) => v > b[i] && a[i - 1] <= b[i - 1] ? 1 : v < b[i] && a[i - 1] >= b[i - 1] ? -1 : 0);
}

export const signalStudies = {
  adxBreak: signals("ADX Breakout · 25", bars => {
    const { plus, minus, adx } = directionalMovement(bars, 14);
    return adx.map((v, i) => v > 25 && adx[i-1] <= 25 ? Math.sign(plus[i] - minus[i]) : 0);
  }),
  booker: signals("Rob Booker Reversal · MACD and Stochastic", bars => {
    const prices = closePrices(bars);
    const k = stochastic(prices, highest(bars, 14), lowest(bars, 14));
    return crosses(ema(prices, 12), ema(prices, 26)).map((v, i) =>
      v > 0 && k[i] < 20 ? 1 : v < 0 && k[i] > 80 ? -1 : 0);
  }),
  emaStrategy: signals("EMA Crossover · 9/26", bars => crosses(ema(closePrices(bars), 9), ema(closePrices(bars), 26))),
  smaStrategy: signals("SMA Crossover · 20/50", bars => crosses(sma(closePrices(bars), 20), sma(closePrices(bars), 50))),
  macdStrategy: signals("MACD Signal Cross", bars => {
    const fast = ema(closePrices(bars), 12), slow = ema(closePrices(bars), 26);
    const macd = fast.map((v, i) => v - slow[i]);
    return crosses(macd, ema(macd, 9));
  }),
  rsiStrategy: signals("RSI · Exit 30/70 Zones", bars => {
    const rsi = relativeStrength(closePrices(bars), 14);
    return rsi.map((v, i) => v > 30 && rsi[i - 1] <= 30 ? 1 : v < 70 && rsi[i - 1] >= 70 ? -1 : 0);
  }),
  bandStrategy: signals("Bollinger Bands Re-entry", bars => {
    const {upper, lower} = bollingerBands(closePrices(bars), 20);
    return bars.map((b, i) => b.close > lower[i] && bars[i-1]?.close <= lower[i-1] ? 1 :
      b.close < upper[i] && bars[i-1]?.close >= upper[i-1] ? -1 : 0);
  }),
  supertrendStrategy: signals("Supertrend Reversal", bars => crosses(closePrices(bars), supertrend(bars, 10).values)),
  sarStrategy: signals("Parabolic SAR Reversal", bars => crosses(closePrices(bars), parabolicSar(bars))),
  dmiStrategy: signals("DMI Cross with ADX above 25", bars => {
    const {plus, minus, adx} = directionalMovement(bars, 14);
    return crosses(plus, minus).map((v,i) => adx[i] > 25 ? v : 0);
  }),
  breakout: signals("Donchian Channel Breakout", bars => {
    const high = highest(bars, 20), low = lowest(bars, 20);
    return bars.map((b, i) => b.close > high[i-1] ? 1 : b.close < low[i-1] ? -1 : 0);
  }),
  momentumStrategy: signals("Momentum Zero Cross", bars => crosses(closePrices(bars), bars.map((_,i) => bars[i-10]?.close ?? NaN))),
};
