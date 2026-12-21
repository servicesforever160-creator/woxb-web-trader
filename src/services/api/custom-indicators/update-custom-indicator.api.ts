import { ENDPOINTS, patch } from "../core";
import { terminalRequest } from "../core/terminal-request";
import type { CustomIndicator, UpdateCustomIndicatorPayload } from "./custom-indicator.types";

export function updateCustomIndicator(
  indicatorId: string,
  payload: UpdateCustomIndicatorPayload,
) {
  return terminalRequest<CustomIndicator>(
    (config) => patch(ENDPOINTS.WEB_TRADER.CUSTOM_INDICATOR_BY_ID(indicatorId), payload, config),
    "Unable to update the custom indicator.",
  );
}
