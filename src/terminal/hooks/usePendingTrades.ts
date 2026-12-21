import { useCallback, useEffect, useState } from "react";
import { getPendingTrades } from "@/src/services/api/trade/get-pending-trades.api";
import type { PendingTradeOrder, SubscribeToTradeEvents } from "@/src/services/api/trade/trade.types";

type PendingTradesLoad = {
  accountId: string;
  orders: PendingTradeOrder[];
  error?: string;
};

export function usePendingTrades(accountId: string | undefined, subscribeToTrades: SubscribeToTradeEvents) {
  const [loaded, setLoaded] = useState<PendingTradesLoad>();
  const [revision, setRevision] = useState(0);
  const refresh = useCallback(() => setRevision((current) => current + 1), []);

  useEffect(() => subscribeToTrades((event) => {
    if (event.type === "reconnect" || (event.type === "pending" && event.order.account_id === accountId)) {
      refresh();
    }
  }), [accountId, refresh, subscribeToTrades]);

  useEffect(() => {
    if (!accountId) return;

    const controller = new AbortController();
    void getPendingTrades(controller.signal).then((result) => {
      if (controller.signal.aborted) return;

      if (result.success && Array.isArray(result.data)) {
        setLoaded({
          accountId,
          orders: result.data.filter((order) => order.account_id === accountId && order.status === "pending"),
        });
      } else {
        setLoaded((current) => ({
          accountId,
          orders: current?.accountId === accountId ? current.orders : [],
          error: result.success ? "The pending orders response is incomplete." : result.message,
        }));
      }
    });

    return () => controller.abort();
  }, [accountId, revision]);

  const current = loaded?.accountId === accountId ? loaded : undefined;
  return {
    orders: current?.orders ?? [],
    error: current?.error,
    loading: Boolean(accountId && !current),
    refresh,
  };
}
