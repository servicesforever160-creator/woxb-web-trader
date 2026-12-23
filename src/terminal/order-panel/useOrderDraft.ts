import { useState } from "react";
import type { PendingTradeKind, TradeProtectionLevel, TradeSide } from "@/src/services/api/trade/trade.types";
import type { MarketQuotes } from "@/src/types/market";
import { pendingCosts, protectionEstimate, type EstimateAccount } from "./protectionEstimate";

export type ProtectionField = { unit: "price" | "pips"; value: string };
export const defaultVolume = "0.10";
const blank: ProtectionField = { unit: "price", value: "" };

function emptyOrder(symbol: string, volume = defaultVolume) {
  return {
    symbol,
    volume,
    side: undefined as TradeSide | undefined,
    orderType: "market" as "market" | "pending",
    entryPrice: "",
    stop_loss: blank,
    take_profit: blank,
  };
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

  const { pipSize: marketPip, precision } = protectionFormat(symbol);
  const pendingPip = symbol === "BTC/USD" ? 0.1 : marketPip;
  const pipSize = order.orderType === "pending" ? pendingPip : marketPip;
  const { side } = order;
  const pendingPrice = Number(order.entryPrice);
  const trigger = Number.isFinite(pendingPrice) && pendingPrice > 0 ? pendingPrice : undefined;
  const quoteFor = (selected: TradeSide | undefined) => selected === "Buy" ? quote?.ask?.price : quote?.bid?.price;
  const entry = order.orderType === "pending" ? trigger : quoteFor(side);
  const reference = order.orderType === "pending" ? trigger : entry ?? quote?.bid?.price ?? quote?.ask?.price;
  const round = (price: number) => Number(price.toFixed(precision));
  const pendingQuote = side ? quoteFor(side) : undefined;
  const hasQuote = pendingQuote !== undefined && Number.isFinite(pendingQuote) && pendingQuote > 0;
  const distance = trigger && hasQuote ? trigger - pendingQuote : undefined;
  const pendingType: PendingTradeKind | undefined = !distance ? undefined
    : (side === "Buy") === (distance < 0) ? "limit" : "stop";
  const pendingLabel = pendingType === "limit" ? "Limit" : pendingType === "stop" ? "Stop" : "";
  const entryHint = !side ? "Select Buy or Sell."
    : !hasQuote ? `Waiting for the ${side === "Buy" ? "ask" : "bid"} price.`
    : distance === undefined ? "Enter an open price."
    : (distance / pipSize).toLocaleString("en-US", {
        signDisplay: "exceptZero", minimumFractionDigits: 1, maximumFractionDigits: 1,
      }) + " pips";
  const entryError = !trigger && order.entryPrice ? "Enter a positive open price."
    : distance === 0 ? `Choose a price above or below the ${side === "Buy" ? "ask" : "bid"}.` : "";

  // Seed the draft once on user selection. Ticks update the distance, never the edited price.
  function initialPrice(selected?: TradeSide) {
    if (order.entryPrice || !selected) return order.entryPrice;
    const price = selected === "Buy" ? quote?.bid?.price : quote?.ask?.price;
    return price && Number.isFinite(price) && price > 0 ? price.toFixed(precision) : "";
  }

  function setOrderType(orderType: "market" | "pending") {
    if (orderType === order.orderType) return;
    const nextPip = orderType === "pending" ? pendingPip : marketPip;
    function convert(field: ProtectionField) {
      if (pipSize === nextPip || field.unit !== "pips" || !field.value) return field;
      return { ...field, value: String(Number((Number(field.value) * pipSize / nextPip).toFixed(8))) };
    }
    setOrder({ ...order, orderType, entryPrice: orderType === "pending" ? initialPrice(side) : order.entryPrice,
      stop_loss: convert(order.stop_loss), take_profit: convert(order.take_profit) });
  }

  function priceAt(level: TradeProtectionLevel, base: number) {
    const field = order[level];
    const value = Number(field.value);
    if (!side || !Number.isFinite(value) || value <= 0) return;
    return field.unit === "price" ? value : round(base + direction(side, level) * value * pipSize);
  }

  function setLevel(level: TradeProtectionLevel, field: ProtectionField) {
    setOrder(current => ({ ...current, [level]: field }));
  }

  function estimate(level: TradeProtectionLevel, previewPrice?: number) {
    if (!side || entry === undefined || entry <= 0) return;
    const price = previewPrice ?? priceAt(level, entry);
    if (price === undefined) return;
    return protectionEstimate({ symbol, side, volume: order.volume, entry, price, pipSize, account, quotes });
  }

  function errorFor(level: TradeProtectionLevel, selected: TradeSide) {
    const field = order[level];
    if (!field.value) return "";
    const value = Number(field.value);
    const name = level === "take_profit" ? "Take Profit" : "Stop Loss";
    if (!Number.isFinite(value) || value <= 0) return name + " must be positive.";
    if (field.unit === "pips") {
      if (order.orderType === "pending" && trigger) {
        const price = priceAt(level, trigger);
        if (!price || !Number.isFinite(price) || price <= 0 || price === trigger) return "Check the distance from the open price.";
      }
      return "";
    }
    const base = order.orderType === "pending" ? trigger : quoteFor(selected);
    const sign = direction(selected, level);
    if (base !== undefined && (value - base) * sign <= 0) {
      const entryLabel = order.orderType === "pending" ? "entry" : selected;
      return name + " must be " + (sign === 1 ? "above" : "below") + " the " + entryLabel + " price.";
    }
    return "";
  }

  return {
    ...order, entry, reference, pipSize, precision, priceAt, setLevel, errorFor, estimate,
    pendingType, pendingLabel, setOrderType, entryHint, entryError, entryStepBase: hasQuote ? round(pendingQuote) : undefined,
    useAbsoluteProtection: pipSize !== marketPip,
    costs: (leverage?: string) => pendingCosts(account, symbol, order.volume, entry, quote, leverage),
    setVolume: (volume: string) => setOrder(current => ({ ...current, volume })),
    setEntryPrice: (entryPrice: string) => setOrder(current => ({ ...current, entryPrice })),
    selectSide: (next: TradeSide) => setOrder(current => ({ ...current, side: next,
      entryPrice: current.orderType === "pending" ? initialPrice(next) : current.entryPrice })),
    cancel: () => setOrder(emptyOrder(symbol, order.volume)),
  };
}

export type OrderDraft = ReturnType<typeof useOrderDraft>;
