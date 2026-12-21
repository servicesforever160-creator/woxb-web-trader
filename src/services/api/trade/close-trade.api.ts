import { ENDPOINTS, post } from "../core";
import { tradeRequest } from "./trade-request";
import type { CloseTradeRequest, CloseTradeResponse } from "./trade.types";

export function closeTrade(payload: CloseTradeRequest) {
  const key = crypto.randomUUID();
  return tradeRequest<CloseTradeResponse>((config) => post(ENDPOINTS.TRADE.CLOSE, payload, {
    ...config,
    headers: {
      ...config.headers,
      "Idempotency-Key": key,
    },
  }));
}
