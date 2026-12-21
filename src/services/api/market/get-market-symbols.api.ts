import { ENDPOINTS, get } from "../core";
import { terminalRequest } from "../core/terminal-request";

export interface MarketSymbolEntry {
  symbol_id: string;
  symbol: string;
  contract_size: string;
  order: number | null;
}

export type MarketSymbols = Record<string, MarketSymbolEntry[]>;

export function getMarketSymbols(signal?: AbortSignal) {
  return terminalRequest<MarketSymbols>(
    (config) => get(ENDPOINTS.SYMBOLS.MARKETS, config),
    "Unable to load market symbols.",
    signal,
  );
}
