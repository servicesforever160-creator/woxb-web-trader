import { ENDPOINTS, post } from "../core";
import { terminalRequest } from "../core/terminal-request";
import type { ChartTemplate, CreateTemplatePayload } from "./templates.types";

export function createTemplate(payload: CreateTemplatePayload) {
  return terminalRequest<ChartTemplate>(
    (config) => post(ENDPOINTS.WEB_TRADER.TEMPLATES, payload, config),
    "Unable to create the template.",
  );
}
