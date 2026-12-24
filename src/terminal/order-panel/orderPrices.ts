import type { MarketQuote } from "@/src/types/market";

const priceFormat = new Intl.NumberFormat("en-US", { maximumFractionDigits: 8 });

export function orderPrices(quote?: MarketQuote) {
  const bid = quote?.bid?.price;
  const ask = quote?.ask?.price;
  return {
    sell: bid === undefined ? "—" : priceFormat.format(bid),
    buy: ask === undefined ? "—" : priceFormat.format(ask),
    spread: bid === undefined || ask === undefined ? "—" : priceFormat.format(ask - bid),
  };
}
