import { ENDPOINTS, get } from "../core";
import { terminalRequest } from "../core/terminal-request";
import type { PriceAlert } from "./price-alerts.types";

export function getPriceAlerts(signal?: AbortSignal) {
  return terminalRequest<PriceAlert[]>(
    (config) => get(ENDPOINTS.WEB_TRADER.PRICE_ALERTS, config),
    "Unable to load price alerts.",
    signal,
  );
}
