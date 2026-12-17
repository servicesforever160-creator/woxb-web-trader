import type { Trade } from "@/src/services/api/trade/trade.types";

export type PositionTabId = "positions" | "orders" | "history" | "accountHistory";

export const EXTRA_POSITION_TABS: { id: PositionTabId; label: string }[] = [
  { id: "orders", label: "Orders" },
  { id: "accountHistory", label: "Account History" },
];

type TradeTabId = Exclude<PositionTabId, "accountHistory">;

export const TRADE_COLUMNS: Record<TradeTabId, string[]> = {
  positions: ["Symbol", "Type", "Lots", "Open Price", "Market Price", "TP", "SL", "P/L", "Risk Score", "Action"],
  orders: ["Order", "Symbol", "Type", "Lots", "Open Price", "Opened", "Status"],
  history: ["Order", "Symbol", "Type", "Lots", "Open Price", "Close Price", "Closed", "P/L"],
};

const tradeDecimalFormat = new Intl.NumberFormat("en", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 3,
  useGrouping: false,
});

const riskScoreFormat = new Intl.NumberFormat("en", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
  useGrouping: false,
});

function formatTradeDecimal(value: string, format = tradeDecimalFormat) {
  const number = Number(value);
  return value?.trim() && Number.isFinite(number) ? format.format(number) : value;
}

export function getTradeCells(tab: TradeTabId, trade: Trade): string[] {
  const lots = tab === "history" ? trade.lots : formatTradeDecimal(trade.lots);
  const tradeDetails = [trade.symbol, trade.type, lots, trade.open_price];

  if (tab === "orders") {
    return [trade.order_number, ...tradeDetails, trade.open_time ?? "-", "Open"];
  }

  if (tab === "history") {
    return [
      trade.order_number,
      ...tradeDetails,
      trade.close_price ?? "-",
      trade.close_time ?? "-",
      trade.pnl,
    ];
  }

  return [
    ...tradeDetails,
    trade.current_price ?? "-",
    trade.take_profit ?? "—",
    trade.stop_loss ?? "—",
    (Number(trade.pnl) > 0 ? "+" : "") + formatTradeDecimal(trade.pnl),
    formatTradeDecimal(trade.risk_score ?? "-", riskScoreFormat),
  ];
}
