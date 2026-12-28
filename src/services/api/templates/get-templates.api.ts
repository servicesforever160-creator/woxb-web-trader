import { ENDPOINTS, get } from "../core";
import { terminalRequest } from "../core/terminal-request";
import type { ChartTemplate } from "./templates.types";

export function getTemplates(signal?: AbortSignal) {
  return terminalRequest<ChartTemplate[]>(
    (config) => get(ENDPOINTS.WEB_TRADER.TEMPLATES, config),
    "Unable to load templates.",
    signal,
  );
}
