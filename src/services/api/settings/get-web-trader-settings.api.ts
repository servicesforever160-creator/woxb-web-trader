import { ENDPOINTS, get } from "../core";
import { terminalRequest } from "../core/terminal-request";
import type { WebTraderSettings } from "./settings.types";

export function getWebTraderSettings(signal?: AbortSignal) {
  return terminalRequest<WebTraderSettings>(
    (config) => get(ENDPOINTS.WEB_TRADER.SETTINGS, config),
    "Unable to load WebTrader settings.",
    signal,
  );
}
