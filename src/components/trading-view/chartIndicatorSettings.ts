import type { ChartIndicator } from "@/src/services/api/indicators/indicators.types";
import { INDICATORS } from "./constants/indicators";
import type { ChartSettings } from "./types/chart";

export function indicatorChartSettings(items: ChartIndicator[], type: ChartSettings["type"]): ChartSettings {
  const settings: ChartSettings = { type, indicators: [], hiddenIndicators: [], indicatorPeriods: {} };
  for (const item of items) {
    if (item.kind !== "builtin" || !Object.hasOwn(INDICATORS, item.indicator_id)) continue;

    const id = item.indicator_id;
    settings.indicators.push(id);
    if (item.hidden) settings.hiddenIndicators!.push(id);
    if (typeof item.inputs?.period === "number") settings.indicatorPeriods![id] = item.inputs.period;
    if (id === "macd") {
      const { fast, slow, signal, source } = item.inputs ?? {};
      if (typeof fast === "number" && typeof slow === "number" && typeof signal === "number"
        && (source === "open" || source === "high" || source === "low" || source === "close")) {
        settings.macdInputs = { fast, slow, signal, source };
      }
    }
  }
  return settings;
}

export function replaceBuiltinIndicators(items: ChartIndicator[], settings: ChartSettings): ChartIndicator[] {
  const builtins = settings.indicators.map((id) => {
    const previous = items.find((item) => item.kind === "builtin" && item.indicator_id === id);
    const inputs = previous?.kind === "builtin" ? { ...previous.inputs } : {};
    if (id === "macd") {
      if (settings.macdInputs) Object.assign(inputs, settings.macdInputs);
      else for (const key of ["fast", "slow", "signal", "source"]) delete inputs[key];
    } else {
      const period = settings.indicatorPeriods?.[id];
      if (period === undefined) delete inputs.period;
      else inputs.period = period;
    }

    return {
      kind: "builtin" as const,
      indicator_id: id,
      hidden: settings.hiddenIndicators?.includes(id) ?? false,
      ...(Object.keys(inputs).length ? { inputs } : {}),
    };
  });

  // Keep custom entries in their existing positions while replacing the built-in list.
  let index = 0;
  return [...items.flatMap<ChartIndicator>((item) => {
    if (item.kind === "custom") return [item];
    const builtin = builtins[index++];
    return builtin ? [builtin] : [];
  }), ...builtins.slice(index)];
}
