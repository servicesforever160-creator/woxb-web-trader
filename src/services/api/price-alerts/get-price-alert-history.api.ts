import { ENDPOINTS, get } from "../core";
import { terminalRequest } from "../core/terminal-request";
import type { PriceAlertHistory } from "./price-alerts.types";

export function getPriceAlertHistory(page = 1, limit = 20, signal?: AbortSignal) {
  return terminalRequest<PriceAlertHistory>(
    (config) => get(ENDPOINTS.WEB_TRADER.PRICE_ALERT_HISTORY, { ...config, params: { page, limit } }),
    "Unable to load price alert history.",
    signal,
  );
}
