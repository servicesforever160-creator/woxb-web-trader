import { isAxiosError } from "axios";
import { ENDPOINTS, get } from "../core";
import type { BackendResponse } from "../core/response";
import { terminalRequest } from "../core/terminal-request";
import type { ChartSettingsRecord } from "./chart-settings.types";

export function getChartSettings(accountId: string, symbolId: string, signal?: AbortSignal) {
  return terminalRequest<ChartSettingsRecord | null>(
    async (config) => {
      try {
        return await get<BackendResponse<ChartSettingsRecord>>(ENDPOINTS.WEB_TRADER.CHART_SETTINGS(accountId, symbolId), config);
      } catch (error) {
        if (isAxiosError<BackendResponse<null>>(error) && error.response?.status === 404
          && error.response.data?.message === "Chart settings not found.") {
          return { ...error.response.data, status: true };
        }
        throw error;
      }
    },
    "Unable to load chart settings.",
    signal,
  );
}
