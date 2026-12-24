import type { PriceAlertSide } from "../price-alerts/price-alerts.types";

export type TradeSide = "Buy" | "Sell";

type StopLoss =
  | { stop_loss: number; stop_loss_pips?: never }
  | { stop_loss?: never; stop_loss_pips: number };

type TakeProfit =
  | { take_profit: number; take_profit_pips?: never }
  | { take_profit?: never; take_profit_pips: number };

export type TradeProtectionLevel = "stop_loss" | "take_profit";

export type PendingTradeKind = "limit" | "stop";

export type OpenTradeRequest = {
  account_id: string;
  symbol: string;
  type: TradeSide;
  lots: number;
  price?: number;
  comment?: string;
} & Partial<StopLoss> & Partial<TakeProfit> & (
  | { order_type?: "market" }
  | {
      order_type: "pending";
      pending_type: PendingTradeKind;
      entry_price: number;
      pending_order_id?: string;
    }
);

export type UpdateTradeProtectionRequest = { trade_id: string } & (
  | (StopLoss & Partial<TakeProfit>)
  | (TakeProfit & Partial<StopLoss>)
);

export type UpdatedTradeProtection = {
  trade_id: string;
  stop_loss: string | null;
  take_profit: string | null;
};

export type ProtectionChange = { trade_id: string } & (
  | { stop_loss: number; take_profit?: number }
  | { stop_loss?: number; take_profit: number }
);

export type ChangeProtection = (change: ProtectionChange) => Promise<string | null>;

export type CloseTradeRequest = {
  trade_id: string;
} & (
  | { order_type?: "market"; price?: number; lots?: number }
  | { order_type: "pending"; price?: never; lots?: never }
);

export type OpenTradeSubmission = {
  key: string;
  body: string;
};

export type Trade = {
  id: string;
  account_id?: string;
  order_number: string;
  symbol: string;
  type: TradeSide;
  lots: string;
  open_price: string;
  current_price?: string | null;
  stop_loss?: string | null;
  last_stop_loss_fill?: "unfilled" | "partial";
  last_take_profit_fill?: "unfilled" | "partial";
  take_profit?: string | null;
  open_time?: string | null;
  close_price: string | null;
  close_time: string | null;
  duration?: number | null;
  pnl: string;
  risk_score?: string | null;
};

export type TradeSocketEvent =
  | { type: "open" | "update" | "close"; trade: Trade }
  | { type: "price-alert"; alert: PriceAlertSocketPayload }
  | { type: "pending"; order: PendingTradeOrder }
  | { type: "execution"; payload: unknown }
  | { type: "reconnect" };

export type SubscribeToTradeEvents = (listener: (event: TradeSocketEvent) => void) => () => void;

export type PriceAlertSocketPayload = {
  type: "price";
  reason: "price_alert";
  alert_id: string;
  trigger_id: string;
  symbol: string;
  price_side: PriceAlertSide;
  target_price: string;
  price: string;
  triggered_at: string;
};

export type PendingTradeOrder = {
  id: string;
  account_id: string;
  trade_id: string | null;
  order_type: "pending";
  status: "pending" | "filled" | "cancelled";
  type: TradeSide;
  symbol: string;
  pending_type: PendingTradeKind;
  entry_price: string;
  lots: string;
  stop_loss: string | null;
  take_profit: string | null;
  comment: string | null;
  created_at: string;
  updated_at: string;
};

export type PendingPrices = { entry_price: number; take_profit?: number; stop_loss?: number };
export type ChangePendingOrder = (order: PendingTradeOrder, prices: PendingPrices) => Promise<string | null>;

export type OpenTradeResponse = (Trade | PendingTradeOrder | { order_link_id: string }) & {
  order_link_id?: string;
};

export type CloseTradeResponse = Trade | PendingTradeOrder | { order_link_id: string } | null;

export type PartialCloseTradeRequest = {
  order_number: string;
  lots: number;
};

export type CloseByTradeRequest = {
  order_number: string;
  opposite_order_number: string;
};

type ClosedTradeLots = {
  trade_id: string;
  order_number: string;
  status: "open" | "closed";
  closed_lots: string;
  remaining_lots: string;
};

export type PartialCloseTradeResponse = ClosedTradeLots | {
  order_number: string;
  requested_lots: string | number;
  order_link_id: string;
};

export type CloseByTradeResponse = {
  matched_lots: string;
  trades: ClosedTradeLots[];
};

export type TradePage = {
  data: Trade[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPreviousPage: boolean;
  };
};
