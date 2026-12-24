import type { Trade } from "@/src/services/api/trade/trade.types";
import { pnlFormat } from "../utils/pnlFormat";
import { positionMark } from "./positionMark";

export type PositionTabId = "positions" | "orders" | "history" | "accountHistory";

export const EXTRA_POSITION_TABS: { id: PositionTabId; label: string }[] = [
  { id: "orders", label: "Orders" },
  { id: "accountHistory", label: "Account History" },
];

type TradeTabId = Exclude<PositionTabId, "accountHistory">;

export const TRADE_COLUMNS: Record<TradeTabId, string[]> = {
  positions: ["Symbol", "Type", "Lots", "Open Price", "Market Price", "TP", "SL", "P/L", "Risk Score", "Action"],
  orders: ["Order", "Symbol", "Type", "Lots", "Open Price", "Opened", "Status"],
  history: ["Symbol", "Type", "Lots", "Open Price", "Close Price", "TP", "SL", "Risk Score", "Closed", "P/L"],
};

const orderLotsFormat = new Intl.NumberFormat("en", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 3,
  useGrouping: false,
});

const riskScoreFormat = new Intl.NumberFormat("en", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
  useGrouping: false,
});

const tradeNumberFormat = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 8,
});

const tradeTimeFormat = new Intl.DateTimeFormat("en-GB", {
  day: "2-digit", month: "short", year: "numeric",
  hour: "2-digit", minute: "2-digit", second: "2-digit",
});

export function formatTradeTime(value?: string | null) {
  const timestamp = value ? Date.parse(value) : NaN;
  return Number.isFinite(timestamp) ? tradeTimeFormat.format(timestamp) : "—";
}

export function formatTradeDecimal(value?: string | number | null, format = tradeNumberFormat) {
  if (value == null || (typeof value === "string" && !value.trim())) return "—";
  const number = Number(value);
  return Number.isFinite(number) ? format.format(number) : "—";
}

export function getTradeCells(tab: TradeTabId, trade: Trade, mark?: ReturnType<typeof positionMark>): string[] {
  if (tab === "orders") {
    return [
      trade.order_number, trade.symbol, trade.type, formatTradeDecimal(trade.lots, orderLotsFormat),
      trade.open_price, trade.open_time ?? "-", "Open",
    ];
  }

  const tradeDetails = [
    trade.symbol, trade.type, formatTradeDecimal(trade.lots), formatTradeDecimal(trade.open_price),
  ];
  const protection = [formatTradeDecimal(trade.take_profit), formatTradeDecimal(trade.stop_loss)];
  const riskScore = formatTradeDecimal(trade.risk_score, riskScoreFormat);
  if (tab === "history") {
    return [
      ...tradeDetails,
      formatTradeDecimal(trade.close_price),
      ...protection,
      riskScore,
      formatTradeTime(trade.close_time),
      formatTradeDecimal(trade.pnl, pnlFormat),
    ];
  }

  const current = mark ?? positionMark(trade, {});
  return [
    ...tradeDetails,
    formatTradeDecimal(current.price > 0 ? current.price : trade.current_price),
    ...protection,
    current.pnl,
    riskScore,
  ];
}
