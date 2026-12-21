import { ENDPOINTS, post } from "../core";
import { terminalRequest } from "../core/terminal-request";
import type { WebTraderSettings } from "./settings.types";

export function resetWebTraderSettings() {
  return terminalRequest<WebTraderSettings>(
    (config) => post(ENDPOINTS.WEB_TRADER.RESET_SETTINGS, undefined, config),
    "Unable to reset WebTrader settings.",
  );
}
