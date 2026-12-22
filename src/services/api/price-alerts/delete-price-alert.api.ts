import { del, ENDPOINTS } from "../core";
import { terminalRequest } from "../core/terminal-request";

export function deletePriceAlert(alertId: string, signal?: AbortSignal) {
  return terminalRequest<null>(
    (config) => del(ENDPOINTS.WEB_TRADER.PRICE_ALERT_BY_ID(alertId), config),
    "Unable to delete the price alert.",
    signal,
  );
}
