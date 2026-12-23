import { ENDPOINTS, post } from "../core";
import { tradeRequest } from "./trade-request";
import type { CloseByTradeRequest, CloseByTradeResponse } from "./trade.types";

export function closeByTrade(payload: CloseByTradeRequest) {
  return tradeRequest<CloseByTradeResponse>((config) => post(ENDPOINTS.TRADE.CLOSE_BY, payload, config));
}
