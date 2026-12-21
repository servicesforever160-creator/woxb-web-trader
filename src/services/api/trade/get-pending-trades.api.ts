import { ENDPOINTS, get } from "../core";
import { tradeRequest } from "./trade-request";
import type { PendingTradeOrder } from "./trade.types";

export function getPendingTrades(signal?: AbortSignal) {
  return tradeRequest<PendingTradeOrder[]>(
    (config) => get(ENDPOINTS.TRADE.PENDING, config),
    signal,
  );
}
