import { useInitialData } from "@/src/terminal/initialData";
import { useEffect, useRef, useState } from "react";
import { getMyAccounts, type WebTraderAccount } from "@/src/services/api/account/get-my-accounts.api";
import { switchWebTraderAccount } from "@/src/services/api/auth/auth.api";
import { getBrowserAccessToken } from "@/src/services/api/core/client";
import { disconnectSocket } from "@/src/services/socket/socket";

type ListState = {
  accounts?: WebTraderAccount[];
  error?: string;
};

export function useAccountSwitcher(open: boolean, accountId?: string) {
  const initialAccounts = useInitialData("accounts");
  const [list, setList] = useState<ListState>({});
  const [attempt, setAttempt] = useState(0);
  const [switching, setSwitching] = useState<string>();
  const [error, setError] = useState("");
  const busy = useRef(false);

  function retry() {
    setList({});
    setError("");
    setAttempt((n) => n + 1);
  }

  useEffect(() => {
    if (!open || !accountId) return;
    const controller = new AbortController();
    const { signal } = controller;
    (initialAccounts() ?? getMyAccounts(signal))
      .then((result) => {
        if (signal.aborted) return;
        if (!result.success || !Array.isArray(result.data?.accounts)) {
          setList({ error: result.success ? "Unable to load trading accounts." : result.message });
          return;
        }
        setList({
          accounts: result.data.accounts.filter(
            (a) => a?.id && a.id !== accountId && !a.isArchived && !a.archivedAt,
          ),
        });
      })
      .catch(() => {
        if (!signal.aborted) setList({ error: "Unable to load trading accounts." });
      });
    return () => controller.abort();
  }, [open, accountId, attempt, initialAccounts]);

  async function select(account: WebTraderAccount) {
    if (
      busy.current ||
      !accountId ||
      account.id === accountId ||
      account.suspended ||
      account.isArchived ||
      account.archivedAt
    )
      return;
    busy.current = true;
    setSwitching(account.id);
    setError("");
    try {
      if (!(await getBrowserAccessToken()))
        throw new Error("Switching requires an active trading session.");
      const result = await switchWebTraderAccount(account.id);
      if (!result.success) throw new Error(result.message);
      if (result.data?.accountId !== account.id || !result.data.token) {
        throw new Error("The switch response did not match the selected account.");
      }
      const save = async () => {
        const previousToken = sessionStorage.getItem("accessToken");
        if (!previousToken) throw new Error("The trading session has expired.");
        const saved = await fetch("/api/get-session", {
          method: "PUT",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${previousToken}` },
          body: JSON.stringify({ ...result.data, account, previousAccountId: accountId }),
        });
        if (!saved.ok)
          throw new Error(
            saved.status === 409
              ? "Your session changed. Reload the terminal before switching accounts."
              : "Could not save the new session. Reopen the terminal from your dashboard.",
          );
      };
      // Serialize cookie writes with token rotation, without locking the API's own refresh.
      if (navigator.locks) await navigator.locks.request("web-trader-session-refresh", save);
      else await save();
      disconnectSocket();
      // TerminalApp initializes storage from the new cookies before starting requests.
      window.location.reload();
    } catch (cause) {
      busy.current = false;
      setSwitching(undefined);
      setError(cause instanceof Error ? cause.message : "Unable to switch trading accounts.");
    }
  }

  return { ...list, retry, select, switching, switchError: error };
}
