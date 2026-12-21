import { ENDPOINTS, post } from "../core";
import { terminalRequest } from "../core/terminal-request";

export function addShortcutSymbols(symbols: string[], signal?: AbortSignal) {
  return terminalRequest<string[]>(
    (config) => post(ENDPOINTS.SYMBOLS.SHORTCUTS, { symbols }, config),
    "Unable to add shortcut symbols.",
    signal,
  );
}
