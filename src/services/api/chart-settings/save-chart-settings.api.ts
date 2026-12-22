import { ENDPOINTS, put } from "../core";
import { terminalRequest } from "../core/terminal-request";
import type { ChartSettingsRecord } from "./chart-settings.types";

export function saveChartSettings(accountId: string, symbolId: string, settings: ChartSettingsRecord) {
  return terminalRequest<ChartSettingsRecord>(
    (config) => put(ENDPOINTS.WEB_TRADER.CHART_SETTINGS(accountId, symbolId), settings, {
      ...config,
      adapter: "fetch",
      fetchOptions: { keepalive: true },
    }),
    "Unable to save chart settings.",
  );
}
