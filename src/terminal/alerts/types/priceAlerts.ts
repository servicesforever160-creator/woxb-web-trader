import type { PriceAlertFields } from "@/src/services/api/price-alerts/price-alerts.types";
import type { alertExpirations } from "../constants/priceAlerts";

export type AlertDraft = {
  id?: string;
  symbolId: string;
  symbol: string;
  label: string;
  side: PriceAlertFields["price_side"];
  price?: string;
  expiry: typeof alertExpirations[number] | "unchanged";
  note: string;
  recurring: boolean;
};
