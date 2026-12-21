import { ENDPOINTS, post } from "../core";
import { terminalRequest } from "../core/terminal-request";
import type { CreateCustomIndicatorPayload, CustomIndicator } from "./custom-indicator.types";

export function createCustomIndicator(payload: CreateCustomIndicatorPayload) {
  return terminalRequest<CustomIndicator>(
    (config) => post(ENDPOINTS.WEB_TRADER.CUSTOM_INDICATORS, payload, config),
    "Unable to create the custom indicator.",
  );
}
