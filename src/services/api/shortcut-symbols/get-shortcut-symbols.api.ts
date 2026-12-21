import { ENDPOINTS, get } from "../core";
import { terminalRequest } from "../core/terminal-request";

export function getShortcutSymbols(signal?: AbortSignal) {
  return terminalRequest<string[]>(
    (config) => get(ENDPOINTS.SYMBOLS.SHORTCUTS, config),
    "Unable to load shortcut symbols.",
    signal,
  );
}
