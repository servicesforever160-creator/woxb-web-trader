import type { MarketSymbols } from "@/src/services/api/market/get-market-symbols.api";
import { INSTRUMENTS } from "../topbar/instruments.data";

export type MarketSymbol = {
  accountSymbol: string;
  baseSymbol: string;
  symbol: string;
  displaySymbol: string;
  category: string;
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
    const accountSymbols = new Set(entries.map(({ symbol }) => symbol));

    return Array.from(accountSymbols, (accountSymbol) => {
      const baseSymbol = getBaseSymbol(accountSymbol);
      const symbol = getQuoteSymbol(accountSymbol);
      const suffixStart = accountSymbol.indexOf(".");
      const displaySymbol = suffixStart === -1 ? symbol : symbol + accountSymbol.slice(suffixStart);

      return { accountSymbol, baseSymbol, symbol, displaySymbol, category };
    });
  });
}
