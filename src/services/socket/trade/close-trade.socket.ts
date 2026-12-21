import type { CloseTradeRequest, CloseTradeResponse } from "../../api/trade/trade.types";
import { tradeSocketRequest } from "./trade-request";

export function closeTrade(payload: CloseTradeRequest, key = crypto.randomUUID()) {
  return tradeSocketRequest<CloseTradeResponse>("trade:close-request", {
    ...payload,
    idempotency_key: key,
  });
}
