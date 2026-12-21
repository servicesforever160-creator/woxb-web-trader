import { ENDPOINTS, get } from "../core";
import { terminalRequest } from "../core/terminal-request";
import type { CustomIndicator } from "./custom-indicator.types";

export function getCustomIndicators(signal?: AbortSignal) {
  return terminalRequest<CustomIndicator[]>(
    (config) => get(ENDPOINTS.WEB_TRADER.CUSTOM_INDICATORS, config),
    "Unable to load custom indicators.",
    signal,
  );
}
