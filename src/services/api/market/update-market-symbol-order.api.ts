import { ENDPOINTS, patch } from "../core";
import { terminalRequest } from "../core/terminal-request";

export interface MarketSymbolOrder {
  symbol_id: string;
  order: number;
}

export interface UpdateMarketSymbolOrderPayload {
  symbols: MarketSymbolOrder[];
}

export function updateMarketSymbolOrder(payload: UpdateMarketSymbolOrderPayload, signal?: AbortSignal) {
  return terminalRequest<MarketSymbolOrder[]>(
    (config) => patch(ENDPOINTS.SYMBOLS.MARKET_ORDER, payload, config),
    "Unable to update market symbol order.",
    signal,
  );
}
