import { ENDPOINTS, get } from "../core";
import { getEnvApiBaseUrl } from "../core/client";
import { TRADE_ENGINE_ORIGIN } from "../core/endpoints";
import { terminalRequest } from "../core/terminal-request";
import type { BackendResponse } from "../core/response";
import type { Candle } from "@/src/types/market";

export type MarketHistoryResponse = Candle[];

export function getMarketHistory(
  symbol: string,
  interval = "5min",
  outputSize: number | string = 200,
  to?: number,
  signal?: AbortSignal,
) {
  return terminalRequest<MarketHistoryResponse>(async (config) => {
    if (!TRADE_ENGINE_ORIGIN) {
      throw new Error("The trading engine URL is not configured.");
    }

    const params = new URLSearchParams({
      symbol: symbol.replaceAll("/", ""),
      interval,
      outputSize: String(outputSize),
    });
    if (to !== undefined) params.set("to", String(to));

    const response = await get<BackendResponse<MarketHistoryResponse>>(
      `${ENDPOINTS.TRADING_CENTER.HISTORY}?${params}`,
      { ...config, baseURL: getEnvApiBaseUrl(TRADE_ENGINE_ORIGIN) },
    );
    if (response.status && !Array.isArray(response.data)) {
      throw new Error("The market history response is incomplete.");
    }
    return response;
  }, "Unable to load market history.", signal);
}
