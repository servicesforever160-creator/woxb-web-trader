import { del, ENDPOINTS } from "../core";
import { terminalRequest } from "../core/terminal-request";

export function removeShortcutSymbols(symbols: string[], signal?: AbortSignal) {
  return terminalRequest<string[]>(
    (config) => del(ENDPOINTS.SYMBOLS.SHORTCUTS, { ...config, data: { symbols } }),
    "Unable to remove shortcut symbols.",
    signal,
  );
}
