import { INDICATORS, type IndicatorId } from "../constants/indicators";
import type { ChartSettings } from "../types/chart";

// These plots need the previous UTC session, sometimes weeks before the first visible bar.
export const dailyIndicators = new Set<IndicatorId>([
  "adr", "standardPivots", "fibPivots", "camarilla", "cpr", "previousDay",
]);

export function historyNeeded(settings: ChartSettings, interval: number) {
  let daily = false;
  let count = 0;
  for (const id of settings.indicators) {
    if (settings.hiddenIndicators?.includes(id)) continue;
    if (id === "fvg") continue; // Extension is a drawing length, not a history requirement.
    if (dailyIndicators.has(id)) {
      daily = true;
      continue;
    }
    const period = settings.indicatorPeriods?.[id] ?? INDICATORS[id].period ?? 0;
    if (period) count = Math.max(count, period + 80);
    if (id === "specialK") count = Math.max(count, 805);
    if (id === "maRibbon" || id === "goldenCross") count = Math.max(count, 280);
    if (["volume24h", "relativeVolumeTime", "sessionProfile", "twap", "vwap", "openingRange", "sessionRange"].includes(id)) {
      count = Math.max(count, Math.ceil(86400 / interval) + 100);
    }
  }
  return { daily, count };
}
