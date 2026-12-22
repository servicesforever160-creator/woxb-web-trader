import { ENDPOINTS, get } from "../core";
import { terminalRequest } from "../core/terminal-request";
import type { FavoriteDrawingToolsRecord } from "./drawings.types";

export function getFavoriteDrawingTools(signal?: AbortSignal) {
  return terminalRequest<FavoriteDrawingToolsRecord>(
    (config) => get(ENDPOINTS.WEB_TRADER.FAVORITE_DRAWING_TOOLS, config),
    "Unable to load favorite drawing tools.",
    signal,
  );
}
