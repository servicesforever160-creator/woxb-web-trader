export type PriceAlertSide = "bid" | "ask";

export interface PriceAlertFields {
  target_price: string | number;
  price_side: PriceAlertSide;
  recurring: boolean;
  expires_at: string | null;
  note: string | null;
}

export type CreatePriceAlertPayload = Pick<PriceAlertFields, "target_price">
  & Partial<Omit<PriceAlertFields, "target_price">>
  & { symbol_id: string };

export type UpdatePriceAlertPayload = Partial<PriceAlertFields>;

export interface PriceAlert extends PriceAlertFields {
  id: string;
  symbol_id: string;
  symbol: string;
  target_price: string;
  created_at: string;
  updated_at: string;
}

export interface PriceAlertTrigger {
  id: string;
  alert_id: string;
  symbol_id: string;
  symbol: string;
  price_side: PriceAlertSide;
  target_price: string;
  triggered_price: string;
  note: string | null;
  triggered_at: string;
}

export interface PriceAlertHistory {
  alerts: PriceAlertTrigger[];
  page: number;
  limit: number;
  total: number;
}
