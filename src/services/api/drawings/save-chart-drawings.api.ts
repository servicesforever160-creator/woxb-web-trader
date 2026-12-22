import { ENDPOINTS, put } from "../core";
import { terminalRequest } from "../core/terminal-request";
import type { Timeframe } from "@/src/components/trading-view/types/chart";
import type { ChartDrawingsRecord, SaveChartDrawingsPayload } from "./drawings.types";

export function saveChartDrawings(
  accountId: string, symbolId: string, timeframe: Timeframe, payload: SaveChartDrawingsPayload, signal?: AbortSignal,
) {
  return terminalRequest<ChartDrawingsRecord>(
    (config) => put(ENDPOINTS.WEB_TRADER.DRAWINGS(accountId, symbolId, timeframe), payload, config),
    "Unable to save chart drawings.",
    signal,
  );
}
