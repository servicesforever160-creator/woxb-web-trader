import { isAxiosError } from "axios";
import { ENDPOINTS, post } from "../core";
import { tradeRequest } from "./trade-request";
import type { OpenTradeRequest, OpenTradeSubmission, Trade } from "./trade.types";

type OpenTradeResponse = (Trade | { order_link_id: string }) & {
  order_link_id?: string;
};

export function prepareOpenTrade(payload: OpenTradeRequest): OpenTradeSubmission {
  return {
    key: crypto.randomUUID(),
    body: JSON.stringify(payload),
  };
}

export async function openTrade({ key, body }: OpenTradeSubmission) {
  let outcomeUnknown = false;
  const result = await tradeRequest<OpenTradeResponse | undefined>(async (config) => {
    try {
      return await post(ENDPOINTS.TRADE.OPEN, body, {
        ...config,
        headers: {
          ...config.headers,
          "Content-Type": "application/json",
          "Idempotency-Key": key,
        },
      });
    } catch (error) {
      if (isAxiosError(error)) {
        const status = error.response?.status;
        outcomeUnknown = status === undefined || status === 408 || status >= 500;
      }
      throw error;
    }
  });

  return { ...result, outcomeUnknown };
}
