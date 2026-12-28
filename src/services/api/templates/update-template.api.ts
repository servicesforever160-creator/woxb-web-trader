import { ENDPOINTS, patch } from "../core";
import { terminalRequest } from "../core/terminal-request";
import type { ChartTemplate, UpdateTemplatePayload } from "./templates.types";

export function updateTemplate(templateId: string, payload: UpdateTemplatePayload) {
  return terminalRequest<ChartTemplate>(
    (config) => patch(ENDPOINTS.WEB_TRADER.TEMPLATE_BY_ID(templateId), payload, config),
    "Unable to update the template.",
  );
}
