import { ENDPOINTS, get } from "../core";
import { terminalRequest } from "../core/terminal-request";

export interface WebTraderAccount {
  id: string;
  nickname: string | null;
  account_number: string;
  balance: string;
  equity: string;
  margin_free: string;
  margin_used: string;
  suspended: boolean;
  isArchived: boolean;
  archivedAt: string | null;
  lastActivityAt: string | null;
  created_at: string;
  updated_at: string;
  account_type: { id: string; name: string };
  swap_type: { id: string; name: string };
  platform: { id: string; name: string };
  mode: { id: string; name: string; execution_mode: "virtual" | "live" | null };
  leverage: { id: string; leverage: number };
  currency: { id: string; code: string };
  account_type_config: Record<string, unknown>;
  promotions?: Record<string, unknown>[];
}

export interface GetMyAccountsResponse {
  accounts: WebTraderAccount[];
}

export function getMyAccounts(signal?: AbortSignal) {
  return terminalRequest<GetMyAccountsResponse>(
    (config) => get(ENDPOINTS.WEB_TRADER.MY_ACCOUNTS, config),
    "Unable to load trading accounts.",
    signal,
  );
}
