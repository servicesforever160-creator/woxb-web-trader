import { useState } from "react";
import type { TradeProtectionLevel, TradeSide } from "@/src/services/api/trade/trade.types";
import type { MarketQuotes } from "@/src/types/market";
import { protectionEstimate, type EstimateAccount } from "./protectionEstimate";

export type ProtectionField = { unit: "price" | "pips"; value: string };
export const defaultVolume = "0.10";
const blank: ProtectionField = { unit: "price", value: "" };

function emptyOrder(symbol: string, volume = defaultVolume) {
  return { symbol, volume, side: undefined as TradeSide | undefined, stop_loss: blank, take_profit: blank };
}

export const direction = (side: TradeSide, level: TradeProtectionLevel) =>
  (side === "Buy") === (level === "take_profit") ? 1 : -1;

export function protectionFormat(symbol: string) {
  const pipSize = symbol.endsWith("/JPY") || /^(BTC|XAU)\//.test(symbol) ? 0.01 : 0.0001;
  return { pipSize, precision: symbol.startsWith("BTC/") ? 2 : pipSize === 0.01 ? 3 : 5 };
}

export function useOrderDraft(symbol: string, quotes: MarketQuotes, account: EstimateAccount, acceptedKey?: string) {
  const quote = quotes[symbol];
  const [order, setOrder] = useState(() => emptyOrder(symbol));
  // A later execution event belongs to the submitted order, never the new draft.
  const [lastAcceptedKey, setLastAcceptedKey] = useState(acceptedKey);
  if (symbol !== order.symbol || acceptedKey !== lastAcceptedKey) {
    setLastAcceptedKey(acceptedKey);
    setOrder(emptyOrder(symbol, order.volume));
  }

  const { pipSize, precision } = protectionFormat(symbol);
  const { side } = order;
  const entry = side === "Buy" ? quote?.ask?.price : quote?.bid?.price;
  const reference = entry ?? quote?.bid?.price ?? quote?.ask?.price;
  const round = (price: number) => Number(price.toFixed(precision));

  function priceAt(level: TradeProtectionLevel, base: number) {
    const field = order[level];
    const value = Number(field.value);
    if (!side || !Number.isFinite(value) || value <= 0) return;
    return field.unit === "price" ? value : round(base + direction(side, level) * value * pipSize);
  }

  function setLevel(level: TradeProtectionLevel, field: ProtectionField) {
    setOrder(current => ({ ...current, [level]: field }));
  }

  function estimate(level: TradeProtectionLevel) {
    if (!side || entry === undefined || entry <= 0) return;
    const price = priceAt(level, entry);
    if (price === undefined) return;
    return protectionEstimate({ symbol, side, volume: order.volume, entry, price, pipSize, account, quotes });
  }

  function errorFor(level: TradeProtectionLevel, selected: TradeSide) {
    const field = order[level];
    if (!field.value) return "";
    const value = Number(field.value);
    const name = level === "take_profit" ? "Take Profit" : "Stop Loss";
    if (!Number.isFinite(value) || value <= 0) return name + " must be positive.";
    if (field.unit === "pips") return "";
    const base = selected === "Buy" ? quote?.ask?.price : quote?.bid?.price;
    const sign = direction(selected, level);
    if (base !== undefined && (value - base) * sign <= 0) {
      return name + " must be " + (sign === 1 ? "above" : "below") + " the " + selected + " price.";
    }
    return "";
  }

  return {
    ...order, entry, reference, pipSize, precision, priceAt, setLevel, errorFor, estimate,
    setVolume: (volume: string) => setOrder(current => ({ ...current, volume })),
    selectSide: (next: TradeSide) => setOrder(current => ({ ...current, side: next })),
    cancel: () => setOrder(emptyOrder(symbol, order.volume)),
  };
}

export type OrderDraft = ReturnType<typeof useOrderDraft>;
