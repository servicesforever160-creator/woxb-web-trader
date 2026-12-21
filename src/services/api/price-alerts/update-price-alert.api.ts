import { ENDPOINTS, patch } from "../core";
import { terminalRequest } from "../core/terminal-request";
import type { PriceAlert, UpdatePriceAlertPayload } from "./price-alerts.types";

export function updatePriceAlert(alertId: string, payload: UpdatePriceAlertPayload, signal?: AbortSignal) {
  return terminalRequest<PriceAlert>(
    (config) => patch(ENDPOINTS.WEB_TRADER.PRICE_ALERT_BY_ID(alertId), payload, config),
    "Unable to update the price alert.",
    signal,
  );
}
