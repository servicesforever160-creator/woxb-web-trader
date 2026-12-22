import { ENDPOINTS, post } from "../core";
import { terminalRequest } from "../core/terminal-request";
import type { CreatePriceAlertPayload, PriceAlert } from "./price-alerts.types";

export function createPriceAlert(payload: CreatePriceAlertPayload, signal?: AbortSignal) {
  return terminalRequest<PriceAlert>(
    (config) => post(ENDPOINTS.WEB_TRADER.PRICE_ALERTS, payload, config),
    "Unable to create the price alert.",
    signal,
  );
}
