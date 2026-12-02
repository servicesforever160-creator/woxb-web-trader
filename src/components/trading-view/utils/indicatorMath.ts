export function rolling(
  values: number[],
  period: number,
  calculate: (window: number[]) => number,
) {
  return values.map((_, index) => {
    if (index < period - 1) return NaN;

    const window = values.slice(index - period + 1, index + 1);
    return window.every(Number.isFinite) ? calculate(window) : NaN;
  });
}

export function sum(values: number[]) {
  return values.reduce((total, value) => total + value, 0);
}

export function mean(values: number[]) {
  return sum(values) / values.length;
}

export function deviation(values: number[]) {
  const average = mean(values);
  return Math.sqrt(mean(values.map((value) => (value - average) ** 2)));
}

export function sma(values: number[], period: number) {
  return rolling(values, period, mean);
}

function smooth(values: number[], period: number, weight: number, seedWithMean: boolean) {
  let average = NaN;
  let total = 0;
  let count = 0;

  return values.map((value) => {
    if (!Number.isFinite(value)) return NaN;

    if (Number.isFinite(average)) {
      average += (value - average) * weight;
    } else if (!seedWithMean) {
      average = value;
    } else {
      total += value;
      count += 1;
      if (count === period) average = total / period;
    }

    return average;
  });
}

export function ema(values: number[], period: number) {
  return smooth(values, period, 2 / (period + 1), false);
}

export function rma(values: number[], period: number) {
  return smooth(values, period, 1 / period, true);
}

export function wma(values: number[], period: number) {
  const weights = period * (period + 1) / 2;
  return rolling(values, period, (window) =>
    sum(window.map((value, index) => value * (index + 1))) / weights,
  );
}

export function change(values: number[], period = 1) {
  return values.map((value, index) => value - values[index - period]);
}

export function ratio(numerator: number, denominator: number) {
  return denominator === 0 ? NaN : numerator / denominator;
}

export function cumulative(values: number[]) {
  let total = 0;

  return values.map((value) => {
    if (Number.isFinite(value)) total += value;
    return total;
  });
}
