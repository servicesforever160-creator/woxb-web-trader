import { del, ENDPOINTS } from "../core";
import { terminalRequest } from "../core/terminal-request";

export function deleteTemplate(templateId: string) {
  return terminalRequest<null>(
    (config) => del(ENDPOINTS.WEB_TRADER.TEMPLATE_BY_ID(templateId), config),
    "Unable to delete the template.",
  );
}
