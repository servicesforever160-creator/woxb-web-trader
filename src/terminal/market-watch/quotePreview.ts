import type { Candle, MarketQuotes } from "@/src/types/market";
import type { Trade } from "@/src/services/api/trade/trade.types";
import { positionMark } from "../positions/positionMark";
import { getQuoteSymbol } from "./symbols.data";

export type DayPreview = { day: string; open: number; closes: number[] };

export function formatQuotePrice(symbol: string, price?: number) {
  return price?.toLocaleString("en-US", {
    minimumFractionDigits: symbol.startsWith("XAU/") || symbol.endsWith("/JPY") ? 3 : 2,
    maximumFractionDigits: 8,
  }) ?? "—";
}

// Use only the already loaded chart. A partial session must not become a daily return.
export function dayPreview(candles: Candle[]): DayPreview | undefined {
  const day = new Date().toISOString().slice(0, 10);
  const first = candles.findLastIndex(candle => candle.date === day + "T00:00:00.000Z");
  if (first < 0 || !(candles[first].open > 0)) return;
  const session = candles.slice(first);
  const count = Math.min(48, session.length);
  const closes = Array.from({ length: count }, (_, i) =>
    session[Math.ceil((i + 1) * session.length / count) - 1].close);
  return { day, open: session[0].open, closes };
}

export type SymbolPnl = { amount: number; estimated: boolean };

export function symbolProfits(positions: ReadonlyMap<string, Trade>, quotes: MarketQuotes, currency?: string) {
  const totals = new Map<string, SymbolPnl>();
  for (const trade of positions.values()) {
    const symbol = getQuoteSymbol(trade.symbol);
    const mark = positionMark(trade, quotes, currency);
    const previous = totals.get(symbol);
    totals.set(symbol, {
      amount: (previous?.amount ?? 0) + Number(mark.pnl),
      estimated: mark.estimated || !!previous?.estimated,
    });
  }
  return totals;
}
