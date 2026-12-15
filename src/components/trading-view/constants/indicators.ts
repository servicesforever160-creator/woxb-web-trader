import type { ChartCandle } from "../types/chart";
import type { IndicatorDefinition, IndicatorPlot, MacdInputs } from "../types/indicators";
import { change, cumulative, ema, mean, ratio, rma, rolling, sma, sum, wma } from "../utils/indicatorMath";
import {
  aroon,
  bollingerBands,
  closePrices,
  directionalMovement,
  doubleSmooth,
  highest,
  kaufmanAverage,
  linearRegression,
  lowest,
  midpointPrices,
  moneyFlow,
  moneyFlowVolume,
  parabolicSar,
  percentageChange,
  relativeStrength,
  stochastic,
  supertrend,
  trueRange,
  typicalPrices,
  volumeIndex,
} from "../utils/indicatorStudies";

const BLUE = "#2962ff";
const ORANGE = "#ff9800";
const PURPLE = "#9c27b0";
const GREEN = "#089981";
const RED = "#f23645";

function line(title: string, values: number[], color = BLUE): IndicatorPlot {
  return { title, values, color };
}

function histogram(title: string, values: number[]): IndicatorPlot {
  return {
    title,
    values,
    kind: "histogram",
    color: GREEN,
    colors: values.map((value) => value >= 0 ? GREEN : RED),
  };
}

function study(
  label: string,
  placement: IndicatorDefinition["placement"],
  calculate: IndicatorDefinition["calculate"],
  period?: number,
  levels?: number[],
): IndicatorDefinition {
  return { label, placement, calculate, period, levels };
}

function priceAverage(
  label: string,
  period: number,
  average: (values: number[], period: number) => number[],
  color = BLUE,
) {
  return study(label, "price", (candles, length) =>
    [line(label, average(closePrices(candles), length), color)], period);
}

function oscillator(
  label: string,
  calculate: (candles: ChartCandle[], period: number) => number[],
  period?: number,
  levels?: number[],
) {
  return study(label, "pane", (candles, length) =>
    [line(label, calculate(candles, length), PURPLE)], period, levels);
}

function bandPlots(upper: number[], basis: number[], lower: number[]) {
  return [line("Upper", upper), line("Basis", basis, ORANGE), line("Lower", lower)];
}

function obv(candles: ChartCandle[]) {
  const direction = change(closePrices(candles));
  return cumulative(candles.map(({ volume }, index) => Math.sign(direction[index]) * volume));
}

export const DEFAULT_MACD_INPUTS: MacdInputs = {
  fast: 12,
  slow: 26,
  signal: 9,
  source: "close",
};

export const INDICATORS = {
  customSma: priceAverage("Custom Moving Average (SMA)", 50, sma, PURPLE),
  sma: priceAverage("Simple Moving Average (SMA)", 20, sma),
  ema: priceAverage("Exponential Moving Average (EMA)", 20, ema, ORANGE),
  wma: priceAverage("Weighted Moving Average (WMA)", 9, wma),
  rma: priceAverage("Smoothed Moving Average (SMMA)", 7, rma, PURPLE),
  dema: priceAverage("Double Exponential Moving Average (DEMA)", 9, (values, period) => {
    const average = ema(values, period);
    const second = ema(average, period);
    return average.map((value, index) => 2 * value - second[index]);
  }),
  tema: priceAverage("Triple Exponential Moving Average (TEMA)", 9, (values, period) => {
    const first = ema(values, period);
    const second = ema(first, period);
    const third = ema(second, period);
    return first.map((value, index) => 3 * (value - second[index]) + third[index]);
  }),
  hma: priceAverage("Hull Moving Average (HMA)", 9, (values, period) => {
    const half = wma(values, Math.floor(period / 2));
    const full = wma(values, period);
    return wma(half.map((value, index) => 2 * value - full[index]), Math.round(Math.sqrt(period)));
  }),
  lsma: priceAverage("Least Squares Moving Average (LSMA)", 25, linearRegression),
  kama: priceAverage("Kaufman Adaptive Moving Average (KAMA)", 10, kaufmanAverage),
  mcginley: priceAverage("McGinley Dynamic", 14, (values, period) => {
    let average = NaN;
    return values.map((value) => {
      const weight = period * (value / average) ** 4;
      average = Number.isFinite(weight) && weight > 0 ? average + (value - average) / weight : value;
      return average;
    });
  }),
  alma: priceAverage("Arnaud Legoux Moving Average (ALMA)", 9, (values, period) => {
    const center = 0.85 * (period - 1);
    const sigma = period / 6;
    const weights = Array.from({ length: period }, (_, index) =>
      Math.exp(-((index - center) ** 2) / (2 * sigma ** 2)),
    );
    const total = sum(weights);

    return rolling(values, period, (window) =>
      sum(window.map((value, index) => value * weights[index])) / total,
    );
  }),
  bollinger: study("Bollinger Bands", "price", (candles, period) => {
    const { upper, basis, lower } = bollingerBands(closePrices(candles), period);
    return bandPlots(upper, basis, lower);
  }, 20),
  donchian: study("Donchian Channels", "price", (candles, period) => {
    const upper = highest(candles, period);
    const lower = lowest(candles, period);
    return bandPlots(upper, upper.map((value, index) => (value + lower[index]) / 2), lower);
  }, 20),
  keltner: study("Keltner Channels", "price", (candles, period) => {
    const basis = ema(closePrices(candles), period);
    const range = ema(trueRange(candles), period);
    return bandPlots(
      basis.map((value, index) => value + 2 * range[index]),
      basis,
      basis.map((value, index) => value - 2 * range[index]),
    );
  }, 20),
  envelope: study("Moving Average Envelope", "price", (candles, period) => {
    const basis = sma(closePrices(candles), period);
    return bandPlots(basis.map((value) => value * 1.1), basis, basis.map((value) => value * 0.9));
  }, 20),
  supertrend: study("Supertrend", "price", (candles, period) => {
    const { values, colors } = supertrend(candles, period);
    return [{ ...line("Supertrend", values, GREEN), colors }];
  }, 10),
  sar: study("Parabolic SAR", "price", (candles) => [{
    ...line("SAR", parabolicSar(candles)),
    kind: "points",
  }]),
  vwap: study("VWAP (UTC Day)", "price", (candles) => {
    const typical = typicalPrices(candles);
    let day = NaN;
    let weightedPrice = 0;
    let totalVolume = 0;

    const values = candles.map(({ time, volume }, index) => {
      const currentDay = Math.floor(time / 86400);
      if (day !== currentDay) {
        day = currentDay;
        weightedPrice = 0;
        totalVolume = 0;
      }

      weightedPrice += typical[index] * volume;
      totalVolume += volume;
      return ratio(weightedPrice, totalVolume);
    });

    return [line("VWAP", values)];
  }),
  vwma: study("Volume Weighted Moving Average (VWMA)", "price", (candles, period) => {
    const volumes = rolling(candles.map(({ volume }) => volume), period, sum);
    const weighted = rolling(candles.map(({ close, volume }) => close * volume), period, sum);
    return [line("VWMA", weighted.map((value, index) => ratio(value, volumes[index])))];
  }, 20),
  rsi: oscillator("Relative Strength Index (RSI)", (candles, period) =>
    relativeStrength(closePrices(candles), period), 14, [30, 50, 70]),
  stoch: study("Stochastic", "pane", (candles, period) => {
    const raw = stochastic(closePrices(candles), highest(candles, period), lowest(candles, period));
    const k = sma(raw, 3);
    return [line("%K", k), line("%D", sma(k, 3), ORANGE)];
  }, 14, [20, 50, 80]),
  stochRsi: study("Stochastic RSI", "pane", (candles, period) => {
    const strength = relativeStrength(closePrices(candles), 14);
    const upper = rolling(strength, period, (window) => Math.max(...window));
    const lower = rolling(strength, period, (window) => Math.min(...window));
    const k = sma(stochastic(strength, upper, lower), 3);
    return [line("%K", k), line("%D", sma(k, 3), ORANGE)];
  }, 14, [20, 50, 80]),
  macd: study("Moving Average Convergence Divergence (MACD)", "pane", (candles, _, inputs = DEFAULT_MACD_INPUTS) => {
    const prices = candles.map((candle) => candle[inputs.source]);
    const fast = ema(prices, inputs.fast);
    const slow = ema(prices, inputs.slow);
    const macd = fast.map((value, index) => value - slow[index]);
    const signal = ema(macd, inputs.signal);
    const difference = macd.map((value, index) => value - signal[index]);
    const colors = difference.map((value, index) => {
      const growing = value > (difference[index - 1] ?? 0);
      return value >= 0
        ? growing ? "#26a69a" : "#80cbc4"
        : growing ? "#ffcdd2" : "#ff5252";
    });

    return [{ ...histogram("Histogram", difference), colors }, line("MACD", macd), line("Signal", signal, ORANGE)];
  }, undefined, [0]),
  atr: oscillator("Average True Range (ATR)", (candles, period) =>
    rma(trueRange(candles), period), 14),
  dmi: study("Directional Movement Index (DMI)", "pane", (candles, period) => {
    const { plus, minus, adx } = directionalMovement(candles, period);
    return [line("+DI", plus, GREEN), line("-DI", minus, RED), line("ADX", adx, ORANGE)];
  }, 14),
  adx: oscillator("Average Directional Index (ADX)", (candles, period) =>
    directionalMovement(candles, period).adx, 14, [25]),
  aroon: study("Aroon", "pane", (candles, period) => {
    const { up, down } = aroon(candles, period);
    return [line("Aroon Up", up, ORANGE), line("Aroon Down", down)];
  }, 14),
  aroonOscillator: oscillator("Aroon Oscillator", (candles, period) => {
    const { up, down } = aroon(candles, period);
    return up.map((value, index) => value - down[index]);
  }, 14, [0]),
  cci: oscillator("Commodity Channel Index (CCI)", (candles, period) =>
    rolling(typicalPrices(candles), period, (window) => {
      const average = mean(window);
      const distance = mean(window.map((value) => Math.abs(value - average)));
      return ratio(window[window.length - 1] - average, 0.015 * distance);
    }), 20, [-100, 0, 100]),
  momentum: oscillator("Momentum", (candles, period) => change(closePrices(candles), period), 10, [0]),
  roc: oscillator("Rate of Change (ROC)", (candles, period) => percentageChange(closePrices(candles), period), 9, [0]),
  williamsR: oscillator("Williams %R", (candles, period) =>
    stochastic(closePrices(candles), highest(candles, period), lowest(candles, period))
      .map((value) => value - 100), 14, [-80, -50, -20]),
  awesome: study("Awesome Oscillator (AO)", "pane", (candles) => {
    const prices = midpointPrices(candles);
    const slow = sma(prices, 34);
    const values = sma(prices, 5).map((value, index) => value - slow[index]);
    const colors = values.map((value, index) => value > values[index - 1] ? GREEN : RED);
    return [{ ...histogram("AO", values), colors }];
  }, undefined, [0]),
  bop: oscillator("Balance of Power", (candles) =>
    candles.map(({ open, high, low, close }) => high === low ? 0 : (close - open) / (high - low)), undefined, [0]),
  bullBearPower: study("Bull Bear Power", "pane", (candles, period) => {
    const average = ema(closePrices(candles), period);
    return [histogram("Bull Bear Power", candles.map(({ high, low }, index) => high + low - 2 * average[index]))];
  }, 13, [0]),
  cmo: oscillator("Chande Momentum Oscillator (CMO)", (candles, period) =>
    rolling(change(closePrices(candles)), period, (window) =>
      100 * ratio(sum(window), sum(window.map(Math.abs))),
    ), 9, [-50, 0, 50]),
  tsi: study("True Strength Index (TSI)", "pane", (candles) => {
    const momentum = change(closePrices(candles));
    const numerator = doubleSmooth(momentum, 25, 13);
    const denominator = doubleSmooth(momentum.map(Math.abs), 25, 13);
    const strength = numerator.map((value, index) => 100 * ratio(value, denominator[index]));
    return [line("TSI", strength), line("Signal", ema(strength, 13), ORANGE)];
  }, undefined, [0]),
  trix: oscillator("TRIX", (candles, period) =>
    percentageChange(ema(doubleSmooth(closePrices(candles), period, period), period), 1), 18, [0]),
  coppock: oscillator("Coppock Curve", (candles, period) => {
    const values = closePrices(candles);
    const fast = percentageChange(values, 11);
    const slow = percentageChange(values, 14);
    return wma(slow.map((value, index) => value + fast[index]), period);
  }, 10, [0]),
  massIndex: oscillator("Mass Index", (candles, period) => {
    const first = ema(candles.map(({ high, low }) => high - low), 9);
    const second = ema(first, 9);
    return rolling(first.map((value, index) => ratio(value, second[index])), period, sum);
  }, 25, [26.5, 27]),
  ulcer: oscillator("Ulcer Index", (candles, period) => {
    const prices = closePrices(candles);
    const peaks = rolling(prices, period, (window) => Math.max(...window));
    const drawdowns = prices.map((value, index) => (100 * ratio(value - peaks[index], peaks[index])) ** 2);
    return sma(drawdowns, period).map(Math.sqrt);
  }, 14),
  bollingerPercent: oscillator("Bollinger Bands %B", (candles, period) => {
    const close = closePrices(candles);
    const { upper, lower } = bollingerBands(close, period);
    return close.map((value, index) => ratio(value - lower[index], upper[index] - lower[index]));
  }, 20, [0, 0.5, 1]),
  bollingerWidth: oscillator("Bollinger BandWidth", (candles, period) => {
    const { upper, basis, lower } = bollingerBands(closePrices(candles), period);
    return basis.map((value, index) => 100 * ratio(upper[index] - lower[index], value));
  }, 20),
  choppiness: oscillator("Choppiness Index", (candles, period) => {
    const range = rolling(trueRange(candles), period, sum);
    const high = highest(candles, period);
    const low = lowest(candles, period);
    return range.map((value, index) => 100 * Math.log10(ratio(value, high[index] - low[index])) / Math.log10(period));
  }, 14, [38.2, 61.8]),
  volume: study("Volume", "volume", (candles) => [{
    ...histogram("Volume", candles.map(({ volume }) => volume)),
    colors: candles.map(({ open, close }) =>
      close >= open ? "rgba(8, 153, 129, 0.35)" : "rgba(242, 54, 69, 0.35)",
    ),
  }]),
  obv: oscillator("On Balance Volume (OBV)", obv),
  nvi: oscillator("Negative Volume Index (NVI)", (candles) => volumeIndex(candles, false)),
  pvi: oscillator("Positive Volume Index (PVI)", (candles) => volumeIndex(candles, true)),
  adl: oscillator("Accumulation/Distribution (ADL)", (candles) => cumulative(moneyFlowVolume(candles))),
  cmf: oscillator("Chaikin Money Flow (CMF)", (candles, period) => {
    const flow = rolling(moneyFlowVolume(candles), period, sum);
    const volume = rolling(candles.map((candle) => candle.volume), period, sum);
    return flow.map((value, index) => ratio(value, volume[index]));
  }, 20, [0]),
  chaikin: oscillator("Chaikin Oscillator", (candles) => {
    const distribution = cumulative(moneyFlowVolume(candles));
    const slow = ema(distribution, 10);
    return ema(distribution, 3).map((value, index) => value - slow[index]);
  }, undefined, [0]),
  mfi: oscillator("Money Flow Index (MFI)", moneyFlow, 14, [20, 80]),
  pvt: oscillator("Price Volume Trend (PVT)", (candles) => {
    const changes = percentageChange(closePrices(candles), 1);
    return cumulative(candles.map(({ volume }, index) => changes[index] * volume / 100));
  }),
  forceIndex: oscillator("Elder's Force Index", (candles, period) => {
    const differences = change(closePrices(candles));
    return ema(candles.map(({ volume }, index) => differences[index] * volume), period);
  }, 13, [0]),
  easeOfMovement: oscillator("Ease of Movement (EOM)", (candles, period) => {
    const distances = change(midpointPrices(candles));
    const movement = candles.map(({ high, low, volume }, index) =>
      10000 * ratio(distances[index] * (high - low), volume),
    );
    return sma(movement, period);
  }, 14, [0]),
  volumeOscillator: oscillator("Volume Oscillator", (candles) => {
    const volumes = candles.map(({ volume }) => volume);
    const short = ema(volumes, 5);
    const long = ema(volumes, 10);
    return short.map((value, index) => 100 * ratio(value - long[index], long[index]));
  }, undefined, [0]),
};

export type IndicatorId = keyof typeof INDICATORS;
