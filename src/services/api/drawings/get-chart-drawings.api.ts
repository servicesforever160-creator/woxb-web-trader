import { ENDPOINTS, get } from "../core";
import { terminalRequest } from "../core/terminal-request";
import type { Timeframe } from "@/src/components/trading-view/types/chart";
import type { ChartDrawingsRecord } from "./drawings.types";

export function getChartDrawings(accountId: string, symbolId: string, timeframe: Timeframe, signal?: AbortSignal) {
  return terminalRequest<ChartDrawingsRecord>(
    (config) => get(ENDPOINTS.WEB_TRADER.DRAWINGS(accountId, symbolId, timeframe), config),
    "Unable to load chart drawings.",
    signal,
  );
}
