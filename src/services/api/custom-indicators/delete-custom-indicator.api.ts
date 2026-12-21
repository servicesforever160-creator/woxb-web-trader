import { del, ENDPOINTS } from "../core";
import { terminalRequest } from "../core/terminal-request";

export function deleteCustomIndicator(indicatorId: string) {
  return terminalRequest<null>(
    (config) => del(ENDPOINTS.WEB_TRADER.CUSTOM_INDICATOR_BY_ID(indicatorId), config),
    "Unable to delete the custom indicator.",
  );
}
