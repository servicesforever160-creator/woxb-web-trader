import { ENDPOINTS, post } from "../core";
import { tradeRequest } from "./trade-request";
import type { PartialCloseTradeRequest, PartialCloseTradeResponse } from "./trade.types";

export function partialCloseTrade(payload: PartialCloseTradeRequest, key = crypto.randomUUID()) {
  return tradeRequest<PartialCloseTradeResponse>((config) => post(ENDPOINTS.TRADE.PARTIAL_CLOSE, payload, {
    ...config,
    headers: {
      ...config.headers,
      "Idempotency-Key": key,
    },
  }));
}
