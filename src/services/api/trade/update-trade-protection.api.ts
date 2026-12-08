import { ENDPOINTS, patch } from "../core";
import { tradeRequest } from "./trade-request";
import type { UpdatedTradeProtection, UpdateTradeProtectionRequest } from "./trade.types";

export function updateTradeProtection(payload: UpdateTradeProtectionRequest, signal?: AbortSignal) {
  return tradeRequest<UpdatedTradeProtection>(
    (config) => patch(ENDPOINTS.TRADE.PROTECTION, payload, config),
    signal,
  );
}
