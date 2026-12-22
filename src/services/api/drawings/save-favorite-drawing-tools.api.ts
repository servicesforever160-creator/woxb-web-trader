import { ENDPOINTS, put } from "../core";
import { terminalRequest } from "../core/terminal-request";
import type { FavoriteDrawingToolsRecord, SaveFavoriteDrawingToolsPayload } from "./drawings.types";

export function saveFavoriteDrawingTools(payload: SaveFavoriteDrawingToolsPayload, signal?: AbortSignal) {
  return terminalRequest<FavoriteDrawingToolsRecord>(
    (config) => put(ENDPOINTS.WEB_TRADER.FAVORITE_DRAWING_TOOLS, payload, config),
    "Unable to save favorite drawing tools.",
    signal,
  );
}
