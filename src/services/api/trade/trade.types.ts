export type TradeSide = "Buy" | "Sell";

type StopLoss =
  | { stop_loss: number; stop_loss_pips?: never }
  | { stop_loss?: never; stop_loss_pips: number };

type TakeProfit =
  | { take_profit: number; take_profit_pips?: never }
  | { take_profit?: never; take_profit_pips: number };

export type TradeProtectionLevel = "stop_loss" | "take_profit";

export type OpenTradeRequest = {
  account_id: string;
  symbol: string;
  type: TradeSide;
  lots: number;
  price?: number;
  comment?: string;
} & Partial<StopLoss> & Partial<TakeProfit>;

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
  price?: number;
};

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
  | { type: "execution"; payload: unknown }
  | { type: "reconnect" };

export type SubscribeToTradeEvents = (listener: (event: TradeSocketEvent) => void) => () => void;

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
