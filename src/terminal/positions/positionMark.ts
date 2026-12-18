import type { Trade } from "@/src/services/api/trade/trade.types";
import type { MarketQuotes } from "@/src/types/market";
import { getQuoteSymbol } from "../market-watch/symbols.data";
import { estimateAmount } from "../order-panel/protectionEstimate";

// Local receipt times order socket messages without comparing server clocks.
export type PricedTrade = Trade & {
  priceReceivedAt?: number;
  pnlSnapshot?: { receivedAt: number; price: number };
};

const display = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 2, maximumFractionDigits: 3, signDisplay: "exceptZero", useGrouping: false,
});

export function positionMark(trade: PricedTrade, quotes: MarketQuotes, currency?: string) {
  const symbol = getQuoteSymbol(trade.symbol);
  const quote = quotes[symbol];
  const side = trade.type === "Buy" ? quote?.bid : quote?.ask;
  const serverPrice = Number(trade.current_price);
  const reported = trade.pnl != null && String(trade.pnl).trim() ? Number(trade.pnl) : NaN;
  const hasPnl = Number.isFinite(reported);
  const snapshot = trade.pnlSnapshot;
  const fromQuote = side && side.price > 0 &&
    (!trade.priceReceivedAt || (side.receivedAt ?? 0) > trade.priceReceivedAt || !(serverPrice > 0));
  const price = fromQuote ? side.price : serverPrice;
  const priceTime = fromQuote ? side.receivedAt : trade.priceReceivedAt;
  const newer = !snapshot || (priceTime ?? 0) > snapshot.receivedAt;
  const reference = snapshot ? snapshot.price : serverPrice;
  const fallback = { price, pnl: hasPnl ? display.format(reported) : "—", estimated: false };

  if (!(price > 0) || !currency || (hasPnl && (!newer || price === reference))) return fallback;

  // Estimate only the movement since the last server valuation. Always start
  // from that snapshot so rounding errors never accumulate between ticks.
  const anchored = hasPnl && reference > 0;
  const entry = anchored ? reference : Number(trade.open_price);
  if (!(entry > 0)) return fallback;
  const delta = estimateAmount({
    symbol, side: trade.type, volume: trade.lots, entry, price, account: { currency }, quotes,
  });
  if (!delta || delta.currency !== currency) return fallback;
  const amount = (anchored ? reported : 0) + delta.amount;
  return { price, pnl: display.format(amount), estimated: true };
}
