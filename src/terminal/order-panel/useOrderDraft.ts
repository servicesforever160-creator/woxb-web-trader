import { useState } from "react";
import type { PendingTradeKind, PendingTradeOrder, TradeProtectionLevel, TradeSide } from "@/src/services/api/trade/trade.types";
import type { MarketQuotes } from "@/src/types/market";
import type { Preferences } from "../settings/preferences";
import { orderCosts, protectionEstimate, sizeByRisk, type EstimateAccount, type RiskInput } from "./protectionEstimate";

export type ProtectionField = { unit: "price" | "pips"; value: string };
export type PendingEdit = { order: PendingTradeOrder; level: "entry_price" | TradeProtectionLevel; price?: number };
export const defaultVolume = "0.10";

function emptyOrder(symbol: string, volume = defaultVolume, riskMode = false) {
  const blank: ProtectionField = { unit: riskMode ? "pips" : "price", value: "" };
  return {
    symbol,
    volume,
    risk: { value: "", unit: "amount" } as RiskInput,
    side: undefined as TradeSide | undefined,
    orderType: "market" as "market" | "pending",
    entryPrice: "",
    entryEdited: false,
    stop_loss: blank,
    take_profit: blank,
  };
}

export const direction = (side: TradeSide, level: TradeProtectionLevel) =>
  (side === "Buy") === (level === "take_profit") ? 1 : -1;

function sideForLevel(level: TradeProtectionLevel, price: number, entry: number): TradeSide {
  return (price > entry) === (level === "take_profit") ? "Buy" : "Sell";
}

export function protectionFormat(symbol: string) {
  const pipSize = symbol.endsWith("/JPY") || /^(BTC|XAU)\//.test(symbol) ? 0.01 : 0.0001;
  return { pipSize, precision: symbol.startsWith("BTC/") ? 2 : pipSize === 0.01 ? 3 : 5 };
}

export function useOrderDraft(symbol: string, quotes: MarketQuotes, account: EstimateAccount,
  acceptedKey: string | undefined, form: Preferences["form"], edit?: PendingEdit) {
  const oneClick = form === "One-click form";
  const riskMode = form === "Risk calculator form";
  const quote = quotes[symbol];
  // Keep calculated sizing and manual volume independent when switching forms.
  const [manual, setManual] = useState(() => {
    if (!edit) return emptyOrder(symbol);
    const initial = emptyOrder(symbol, edit.order.lots);
    const value = (level: PendingEdit["level"]) => {
      const price = edit.level === level && edit.price !== undefined ? edit.price : Number(edit.order[level]);
      return price > 0 ? String(price) : "";
    };
    initial.orderType = "pending";
    initial.side = edit.order.type;
    initial.entryPrice = value("entry_price");
    initial.entryEdited = true;
    initial.take_profit = { unit: "price", value: value("take_profit") };
    initial.stop_loss = { unit: "price", value: value("stop_loss") };
    return initial;
  });
  const [calculator, setCalculator] = useState(() => emptyOrder(symbol, "", true));
  const order = riskMode ? calculator : manual;
  const setOrder = riskMode ? setCalculator : setManual;
  const { pipSize: marketPip, precision } = protectionFormat(symbol);
  const oneClickLimit = oneClick && order.orderType === "pending";
  const marketPrice = quote?.bid?.price ?? quote?.ask?.price;
  // In one-click mode the submit button determines the side, even after a regular preview.
  const side = oneClick ? undefined : order.side;

  function initialPrice(selected?: TradeSide) {
    if (riskMode && (order.entryPrice || !selected)) return order.entryPrice;
    if (!riskMode && order.entryEdited) return order.entryPrice;
    // Keep the entry used to place TP/SL when the user then picks a side.
    if (order.entryPrice && (order.take_profit.value || order.stop_loss.value)) return order.entryPrice;
    const price = selected === "Sell" ? quote?.ask?.price : selected === "Buy" ? quote?.bid?.price : marketPrice;
    return price && Number.isFinite(price) && price > 0 ? price.toFixed(precision) : "";
  }

  // A later execution event belongs to the submitted order, never the new draft.
  const [lastAcceptedKey, setLastAcceptedKey] = useState(acceptedKey);
  if (symbol !== order.symbol || acceptedKey !== lastAcceptedKey) {
    setLastAcceptedKey(acceptedKey);
    const next = emptyOrder(symbol, manual.volume);
    if (oneClick && symbol === order.symbol) next.orderType = order.orderType;
    setManual(next);
    setCalculator(emptyOrder(symbol, "", true));
  } else if (!riskMode && order.orderType === "pending" && !order.entryEdited && !order.entryPrice) {
    // A quote may arrive after the tab opens. Never refill a field the user cleared.
    const entryPrice = initialPrice(side);
    if (entryPrice) setManual({ ...order, entryPrice });
  }

  const pendingPip = symbol === "BTC/USD" ? 0.1 : marketPip;
  const pipSize = order.orderType === "pending" ? pendingPip : marketPip;
  const pendingPrice = Number(order.entryPrice);
  const trigger = Number.isFinite(pendingPrice) && pendingPrice > 0 ? pendingPrice : undefined;
  const quoteFor = (selected: TradeSide | undefined) => selected === "Buy" ? quote?.ask?.price : quote?.bid?.price;
  const entry = order.orderType === "pending" ? trigger : quoteFor(side);
  const reference = order.orderType === "pending" ? trigger : entry ?? marketPrice;
  const round = (price: number) => Number(price.toFixed(precision));
  const pendingQuote = oneClickLimit ? marketPrice : side ? quoteFor(side) : undefined;
  const hasQuote = pendingQuote !== undefined && Number.isFinite(pendingQuote) && pendingQuote > 0;
  const distance = trigger && hasQuote ? trigger - pendingQuote : undefined;
  const pendingType: PendingTradeKind | undefined = oneClickLimit ? "limit" : !distance ? undefined
    : (side === "Buy") === (distance < 0) ? "limit" : "stop";
  const pendingLabel = pendingType === "limit" ? "Limit" : pendingType === "stop" ? "Stop" : "";
  const entryHint = oneClick ? "Buy below the ask or sell above the bid."
    : !side ? "Select Buy or Sell."
    : !hasQuote ? `Waiting for the ${side === "Buy" ? "ask" : "bid"} price.`
    : distance === undefined ? "Enter an open price."
    : (distance / pipSize).toLocaleString("en-US", {
        signDisplay: "exceptZero", minimumFractionDigits: 1, maximumFractionDigits: 1,
      }) + " pips";
  const entryError = !trigger && order.entryPrice ? "Enter a positive open price."
    : !oneClick && distance === 0 ? `Choose a price above or below the ${side === "Buy" ? "ask" : "bid"}.` : "";

  function canSubmitSide(selected: TradeSide) {
    const price = quoteFor(selected);
    if (price === undefined || !Number.isFinite(price) || price <= 0) return false;
    if (order.orderType === "market") return true;
    return trigger !== undefined && (selected === "Buy" ? trigger < price : trigger > price);
  }

  // The preview needs a direction for TP/SL. Only the clicked button chooses the order side.
  function pendingPreviewSide(): TradeSide | undefined {
    if (side || riskMode || !trigger) return side;
    const buy = canSubmitSide("Buy");
    const sell = canSubmitSide("Sell");
    if (oneClickLimit && !buy) return sell ? "Sell" : undefined;
    if (oneClickLimit && !sell) return "Buy";
    // A regular pending order can also be a stop. Keep its entered levels stable across ticks.
    for (const level of ["take_profit", "stop_loss"] as const) {
      const field = order[level];
      const price = Number(field.value);
      if (field.unit !== "price" || !Number.isFinite(price) || price <= 0 || price === trigger) continue;
      return sideForLevel(level, price, trigger);
    }
    return sell && !buy ? "Sell" : "Buy";
  }
  const previewSide = order.orderType === "pending" ? pendingPreviewSide() : side;

  function setOrderType(orderType: "market" | "pending") {
    if (orderType === order.orderType) return;
    const nextPip = orderType === "pending" ? pendingPip : marketPip;
    function convert(field: ProtectionField) {
      if (pipSize === nextPip || field.unit !== "pips" || !field.value) return field;
      return { ...field, value: String(Number((Number(field.value) * pipSize / nextPip).toFixed(8))) };
    }
    const entryPrice = orderType === "pending" ? initialPrice(side)
      : !riskMode && !order.entryEdited ? "" : order.entryPrice;
    setOrder({ ...order, side, orderType, entryPrice, entryEdited: order.entryEdited && !!entryPrice,
      stop_loss: convert(order.stop_loss), take_profit: convert(order.take_profit) });
  }

  function priceAt(level: TradeProtectionLevel, base: number, selected = previewSide) {
    const field = order[level];
    const value = Number(field.value);
    if (!Number.isFinite(value) || value <= 0) return;
    if (field.unit === "price") return value;
    if (!selected) return;
    return round(base + direction(selected, level) * value * pipSize);
  }

  function setLevel(level: TradeProtectionLevel, field: ProtectionField) {
    setOrder(current => ({ ...current, [level]: field }));
  }

  function estimate(level: TradeProtectionLevel, previewPrice?: number) {
    if (!previewSide || entry === undefined || entry <= 0) return;
    const price = previewPrice ?? priceAt(level, entry);
    if (price === undefined) return;
    const estimateSide = !side && !oneClick && previewPrice !== undefined
      ? sideForLevel(level, price, entry) : previewSide;
    return protectionEstimate({ symbol, side: estimateSide, volume, entry, price, pipSize, account, quotes }, riskMode);
  }

  function errorFor(level: TradeProtectionLevel, selected: TradeSide) {
    const field = order[level];
    if (!field.value) return "";
    const value = Number(field.value);
    const name = level === "take_profit" ? "Take Profit" : "Stop Loss";
    if (!Number.isFinite(value) || value <= 0) return name + " must be positive.";
    if (field.unit === "pips") {
      if ((order.orderType === "pending" || riskMode) && entry) {
        const price = priceAt(level, entry, selected);
        if (!price || !Number.isFinite(price) || price <= 0 || price === entry) return "Check the distance from the open price.";
        if (riskMode && Math.abs(Math.abs(price - entry) - value * pipSize) > 1e-8) {
          return "Use a distance that matches the instrument’s price precision.";
        }
      }
      return "";
    }
    if (riskMode && value !== Number(value.toFixed(8))) return "Enter a price with up to 8 decimal places.";
    const base = order.orderType === "pending" ? trigger : quoteFor(selected);
    const sign = direction(selected, level);
    if (base !== undefined && (value - base) * sign <= 0) {
      const entryLabel = order.orderType === "pending" ? "entry" : selected;
      return name + " must be " + (sign === 1 ? "above" : "below") + " the " + entryLabel + " price.";
    }
    return "";
  }

  const sizing = riskMode ? sizeByRisk({
    risk: order.risk, account, symbol, quotes, side, entry,
    stop: side && entry && !errorFor("stop_loss", side) ? priceAt("stop_loss", entry) : undefined,
  }) : undefined;
  const volume = riskMode ? sizing?.volume ?? "" : order.volume;

  return {
    ...order, side, previewSide, volume, oneClick, riskMode, canSubmitSide, entry, reference, pipSize, precision, priceAt, setLevel, errorFor, estimate,
    currency: account.currency, riskError: sizing?.error,
    setRisk: (risk: RiskInput) => setOrder(current => ({ ...current, risk })),
    pendingType, pendingLabel, setOrderType, entryHint, entryError, entryStepBase: hasQuote ? round(pendingQuote) : undefined,
    useAbsoluteProtection: pipSize !== marketPip,
    costs: (leverage?: string) => orderCosts(account, symbol, volume,
      oneClick && order.orderType === "market" ? quote?.ask?.price ?? quote?.bid?.price : entry, quote, leverage),
    setVolume: (volume: string) => setOrder(current => ({ ...current, volume })),
    setEntryPrice: (entryPrice: string) => setOrder(current => ({ ...current, entryPrice, entryEdited: true })),
    selectSide: (next: TradeSide) => setOrder(current => {
      const switching = current.side !== undefined && current.side !== next;
      return {
        ...current, side: next,
        entryPrice: current.orderType === "pending" && (current.side !== next || !current.entryPrice)
          ? initialPrice(next) : current.entryPrice,
        take_profit: switching ? { ...current.take_profit, value: "" } : current.take_profit,
        stop_loss: switching ? { ...current.stop_loss, value: "" } : current.stop_loss,
      };
    }),
    cancel: () => setOrder(emptyOrder(symbol, order.volume, riskMode)),
  };
}

export type OrderDraft = ReturnType<typeof useOrderDraft>;
