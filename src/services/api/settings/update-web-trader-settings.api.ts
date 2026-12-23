import { ENDPOINTS, patch } from "../core";
import { terminalRequest } from "../core/terminal-request";
import type { WebTraderPreferences, WebTraderSettings } from "./settings.types";

export function updateWebTraderSettings(settings: Partial<WebTraderPreferences>, signal?: AbortSignal) {
  return terminalRequest<WebTraderSettings>(
    (config) => patch(ENDPOINTS.WEB_TRADER.SETTINGS, settings, config),
    "Unable to update WebTrader settings.",
    signal,
  );
}
