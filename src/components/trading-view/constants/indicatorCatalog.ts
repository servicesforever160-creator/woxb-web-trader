import { INDICATORS, type IndicatorId } from "./indicators";
import { patternStudies, signalStudies } from "./signalStudies";
import { profileStudies } from "./profileStudies";

export const tabs = ["Indicators", "Strategies", "Profiles", "Patterns"] as const;
export type Tab = typeof tabs[number];

function category(id: IndicatorId): Tab {
  if (Object.hasOwn(patternStudies, id)) return "Patterns";
  if (Object.hasOwn(signalStudies, id)) return "Strategies";
  if (Object.hasOwn(profileStudies, id)) return "Profiles";
  return "Indicators";
}

// Menu names are independent of persistent study IDs, chart labels and search aliases.
const names: Partial<Record<IndicatorId, string>> = {
  advanceDeclineBars: "Advance-decline ratio (bars)",
  alma: "Arnaud Legoux moving average",
  autoFib: "Auto fib retracement",
  autoFibExtension: "Auto fib extension",
  bollingerWidth: "Bollinger bandwidth",
  upDownVolume: "Up/down volume",
  volumeDelta: "Volume delta",
  vwap: "Volume-weighted average price",
  vwma: "Volume-weighted moving average",
  autoVwap: "VWAP auto-anchored",
  fractals: "Williams fractal",
  williamsR: "Williams percent range",
  zigzag: "Zigzag",
  woodies: "Woodies CCI",
  macd: "Moving average convergence divergence",
  obv: "On-balance volume",
  twap: "Time-weighted average price",
  stochRsi: "Stochastic RSI",
  sar: "Parabolic SAR",
};

const extras = new Set<IndicatorId>([
  "customSma", "absolutePrice", "acceleration", "adxr", "ohlc4", "ratings", "ulcer", "variance", "vidya",
  "volumeMA", "volumeOscillator", "volumeRoc", "weightedClose", "weightedRoc", "zlema", "zScore",
]);

function menuLabel(id: IndicatorId, label: string) {
  if (names[id]) return names[id];
  return label.replace(/ \([A-Z0-9 ]+\)$/, "").replace(/\b[A-Z][a-z]+/g,
    (word, index) => index === 0 ? word : word.toLowerCase());
}

export const normalize = (text: string) => text.toLowerCase().replace(/[^a-z0-9%]+/g, " ").trim();

export const catalog = (Object.keys(INDICATORS) as IndicatorId[]).map(id => {
  const { label: original, placement } = INDICATORS[id];
  const tab = category(id);
  const label = tab === "Indicators" ? menuLabel(id, original) : original;
  const keywords = normalize([label, original, id, tab, placement, id === "fvg" ? "LuxAlgo fair value gaps" : ""].join(" "));
  const volume = /volume|money flow|chaikin|accumulation|vwap|klinger|force index|ease of movement/i.test(original);
  return { id, label, original, tab, placement, keywords, volume, extra: extras.has(id) };
}).sort((a, b) => normalize(a.label).localeCompare(normalize(b.label), "en"));
