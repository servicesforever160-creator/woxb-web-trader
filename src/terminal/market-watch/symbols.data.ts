import type { MarketSymbols } from "@/src/services/api/market/get-market-symbols.api";
import { INSTRUMENTS } from "../topbar/constants/instruments.data";

export type MarketSymbol = {
  symbolId: string;
  accountSymbol: string;
  baseSymbol: string;
  symbol: string;
  displaySymbol: string;
  contractSize: number;
  category: string;
  order: number | null;
};

export function getBaseSymbol(symbol: string) {
  return symbol.split(".")[0].replaceAll("/", "").toUpperCase();
}

export function getQuoteSymbol(symbol: string) {
  const base = getBaseSymbol(symbol);
  const known = INSTRUMENTS.find(instrument => getBaseSymbol(instrument.symbol) === base);
  const pair = /^(.*?)(USDT|USDC|USD|EUR|GBP|JPY|CHF|CAD|AUD|NZD|BTC|ETH)$/.exec(base);
  return known?.symbol ?? (pair?.[1] ? pair[1] + "/" + pair[2] : base);
}

export function toMarketSymbols(categories: MarketSymbols): MarketSymbol[] {
  return Object.entries(categories).flatMap(([category, entries]) => {
    const accountSymbols = new Map(entries.map((entry) => [entry.symbol, entry]));

    return Array.from(accountSymbols, ([accountSymbol, entry]) => {
      const baseSymbol = getBaseSymbol(accountSymbol);
      const symbol = getQuoteSymbol(accountSymbol);
      const suffixStart = accountSymbol.indexOf(".");
      const displaySymbol = suffixStart === -1 ? symbol : symbol + accountSymbol.slice(suffixStart);

      return {
        symbolId: entry.symbol_id, accountSymbol, baseSymbol, symbol, displaySymbol,
        category, contractSize: Number(entry.contract_size), order: entry.order,
      };
    });
  });
}

export function chartSymbolCookie(accountId: string) {
  return "woxb.chart.symbol." + encodeURIComponent(accountId);
}

export function resolveActiveSymbol(symbols: string[], selected: string) {
  return symbols.includes(selected) ? selected : symbols[0] ?? "";
}
