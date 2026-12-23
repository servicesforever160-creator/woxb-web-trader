import type { MarketQuote } from "@/src/types/market";

const priceFormat = new Intl.NumberFormat("en-US", { maximumFractionDigits: 8 });

export function orderPrices(quote?: MarketQuote, precision?: number) {
  const bid = quote?.bid?.price;
  const ask = quote?.ask?.price;
  const format = (value: number, digits?: number) => digits === undefined ? priceFormat.format(value)
    : value.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: 8 });
  return {
    sell: bid === undefined ? "—" : format(bid, precision),
    buy: ask === undefined ? "—" : format(ask, precision),
    spread: bid === undefined || ask === undefined ? "—" : format(ask - bid, precision === undefined ? undefined : 2),
  };
}
