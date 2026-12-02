import type { ChartCandle } from "../types/chart";
import { change, deviation, ema, mean, ratio, rma, rolling, sma, sum } from "./indicatorMath";

export function closePrices(candles: ChartCandle[]) {
  return candles.map(({ close }) => close);
}

export function typicalPrices(candles: ChartCandle[]) {
  return candles.map(({ high, low, close }) => (high + low + close) / 3);
}

export function midpointPrices(candles: ChartCandle[]) {
  return candles.map(({ high, low }) => (high + low) / 2);
}

export function trueRange(candles: ChartCandle[]) {
  return candles.map(({ high, low }, index) => {
    const previousClose = candles[index - 1]?.close;
    return previousClose === undefined
      ? high - low
      : Math.max(high - low, Math.abs(high - previousClose), Math.abs(low - previousClose));
  });
}

export function highest(candles: ChartCandle[], period: number) {
  return rolling(candles.map(({ high }) => high), period, (window) => Math.max(...window));
}

export function lowest(candles: ChartCandle[], period: number) {
  return rolling(candles.map(({ low }) => low), period, (window) => Math.min(...window));
}

export function relativeStrength(values: number[], period: number) {
  const changes = change(values);
  const gains = rma(changes.map((value) => Math.max(value, 0)), period);
  const losses = rma(changes.map((value) => Math.max(-value, 0)), period);

  return gains.map((gain, index) => {
    const loss = losses[index];
    if (!Number.isFinite(gain) || !Number.isFinite(loss)) return NaN;

    return loss === 0 ? 100 : 100 - 100 / (1 + gain / loss);
  });
}

export function stochastic(values: number[], highs: number[], lows: number[]) {
  return values.map((value, index) =>
    100 * ratio(value - lows[index], highs[index] - lows[index]),
  );
}

export function bollingerBands(values: number[], period: number) {
  const basis = sma(values, period);
  const width = rolling(values, period, deviation).map((value) => value * 2);

  return {
    basis,
    upper: basis.map((value, index) => value + width[index]),
    lower: basis.map((value, index) => value - width[index]),
  };
}

export function directionalMovement(candles: ChartCandle[], period: number) {
  const up = change(candles.map(({ high }) => high));
  const down = change(candles.map(({ low }) => -low));
  const range = rma(trueRange(candles).map((value, index) => index === 0 ? NaN : value), period);
  const positive = rma(up.map((value, index) => index === 0 ? NaN : value > down[index] && value > 0 ? value : 0), period);
  const negative = rma(down.map((value, index) => index === 0 ? NaN : value > up[index] && value > 0 ? value : 0), period);
  const plus = positive.map((value, index) => range[index] === 0 ? 0 : 100 * ratio(value, range[index]));
  const minus = negative.map((value, index) => range[index] === 0 ? 0 : 100 * ratio(value, range[index]));
  const dx = plus.map((value, index) => {
    const total = value + minus[index];
    return total === 0 ? 0 : 100 * ratio(Math.abs(value - minus[index]), total);
  });

  return { plus, minus, adx: rma(dx, period) };
}

export function supertrend(candles: ChartCandle[], period: number) {
  const atr = rma(trueRange(candles), period);
  let upper = NaN;
  let lower = NaN;
  let bullish = false;

  const colors: string[] = [];
  const values = candles.map(({ high, low, close }, index) => {
    if (!Number.isFinite(atr[index])) return NaN;

    const midpoint = (high + low) / 2;
    const upperBand = midpoint + 3 * atr[index];
    const lowerBand = midpoint - 3 * atr[index];
    const previousClose = candles[index - 1]?.close ?? close;

    if (!Number.isFinite(upper) || upperBand < upper || previousClose > upper) upper = upperBand;
    if (!Number.isFinite(lower) || lowerBand > lower || previousClose < lower) lower = lowerBand;

    if (Number.isFinite(atr[index - 1])) {
      bullish = bullish ? close >= lower : close > upper;
    }

    colors[index] = bullish ? "#089981" : "#f23645";
    return bullish ? lower : upper;
  });

  return { values, colors };
}

export function moneyFlow(candles: ChartCandle[], period: number) {
  const typical = typicalPrices(candles);
  const changes = change(typical);
  const flows = candles.map(({ volume }, index) => typical[index] * volume);
  const positive = rolling(flows.map((value, index) => changes[index] > 0 ? value : 0), period, sum);
  const negative = rolling(flows.map((value, index) => changes[index] < 0 ? value : 0), period, sum);

  return positive.map((value, index) => 100 * ratio(value, value + negative[index]));
}

export function moneyFlowVolume(candles: ChartCandle[]) {
  return candles.map(({ high, low, close, volume }) =>
    high === low ? 0 : ((2 * close - high - low) / (high - low)) * volume,
  );
}

export function linearRegression(values: number[], period: number) {
  const averageX = (period - 1) / 2;
  const varianceX = period * (period ** 2 - 1) / 12;

  return rolling(values, period, (window) => {
    const slope = sum(window.map((value, index) => (index - averageX) * value)) / varianceX;
    return mean(window) + slope * averageX;
  });
}

export function percentageChange(values: number[], period: number) {
  return change(values, period).map((value, index) => 100 * ratio(value, values[index - period]));
}

export function doubleSmooth(values: number[], slow: number, fast: number) {
  return ema(ema(values, slow), fast);
}

export function aroon(candles: ChartCandle[], period: number) {
  function age(window: number[], extreme: number) {
    return 100 * window.lastIndexOf(extreme) / period;
  }

  const up = rolling(candles.map(({ high }) => high), period + 1, (window) =>
    age(window, Math.max(...window)),
  );
  const down = rolling(candles.map(({ low }) => low), period + 1, (window) =>
    age(window, Math.min(...window)),
  );

  return { up, down };
}

export function parabolicSar(candles: ChartCandle[]) {
  let rising = false;
  let sar = NaN;
  let extreme = NaN;
  let acceleration = 0.02;

  return candles.map(({ close, high, low }, index) => {
    const previous = candles[index - 1];
    if (!previous) return NaN;

    let trendChanged = index === 1;
    if (trendChanged) {
      rising = close > previous.close;
      sar = rising ? previous.low : previous.high;
      extreme = rising ? high : low;
    }

    sar += acceleration * (extreme - sar);

    if (rising ? sar > low : sar < high) {
      sar = rising ? Math.max(high, extreme) : Math.min(low, extreme);
      rising = !rising;
      extreme = rising ? high : low;
      acceleration = 0.02;
      trendChanged = true;
    }

    if (!trendChanged && (rising ? high > extreme : low < extreme)) {
      extreme = rising ? high : low;
      acceleration = Math.min(0.2, acceleration + 0.02);
    }

    const earlier = candles[index - 2] ?? previous;
    sar = rising ? Math.min(sar, previous.low, earlier.low) : Math.max(sar, previous.high, earlier.high);
    return sar;
  });
}

export function kaufmanAverage(values: number[], period: number) {
  const direction = change(values, period);
  const volatility = rolling(change(values).map(Math.abs), period, sum);
  const fast = 2 / 3;
  const slow = 2 / 31;
  let average = NaN;

  return values.map((value, index) => {
    if (!Number.isFinite(volatility[index])) return NaN;

    const efficiency = volatility[index] === 0 ? 0 : Math.abs(direction[index]) / volatility[index];
    const weight = (efficiency * (fast - slow) + slow) ** 2;
    average = Number.isFinite(average) ? average + weight * (value - average) : values[index - 1];
    return average;
  });
}

export function volumeIndex(candles: ChartCandle[], increasingVolume: boolean) {
  let level = 1000;

  return candles.map(({ close, volume }, index) => {
    const previous = candles[index - 1];
    if (!previous || previous.close === 0) return level;

    const matched = increasingVolume ? volume > previous.volume : volume < previous.volume;
    if (matched) level *= close / previous.close;
    return level;
  });
}
