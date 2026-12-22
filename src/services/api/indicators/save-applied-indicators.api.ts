import { ENDPOINTS, put } from "../core";
import { terminalRequest } from "../core/terminal-request";
import type { AppliedIndicatorsRecord, SaveAppliedIndicatorsPayload } from "./indicators.types";

export function saveAppliedIndicators(
  accountId: string, symbolId: string, payload: SaveAppliedIndicatorsPayload, signal?: AbortSignal,
) {
  return terminalRequest<AppliedIndicatorsRecord>(
    (config) => put(ENDPOINTS.WEB_TRADER.INDICATORS(accountId, symbolId), payload, config),
    "Unable to save applied indicators.",
    signal,
  );
}
