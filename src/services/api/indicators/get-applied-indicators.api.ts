import { ENDPOINTS, get } from "../core";
import { terminalRequest } from "../core/terminal-request";
import type { AppliedIndicatorsRecord } from "./indicators.types";

export function getAppliedIndicators(accountId: string, symbolId: string, signal?: AbortSignal) {
  return terminalRequest<AppliedIndicatorsRecord>(
    (config) => get(ENDPOINTS.WEB_TRADER.INDICATORS(accountId, symbolId), config),
    "Unable to load applied indicators.",
    signal,
  );
}
