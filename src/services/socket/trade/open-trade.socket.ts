import type { OpenTradeResponse, OpenTradeSubmission } from "../../api/trade/trade.types";
import { tradeSocketRequest } from "./trade-request";

export function openTrade({ key, body }: OpenTradeSubmission) {
  return tradeSocketRequest<OpenTradeResponse | null>("trade:open-request", {
    ...JSON.parse(body),
    idempotency_key: key,
  });
}
