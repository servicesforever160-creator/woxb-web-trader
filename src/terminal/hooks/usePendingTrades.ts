import { useInitialData } from "@/src/terminal/initialData";
import { useCallback, useEffect, useRef, useState } from "react";
import { getPendingTrades } from "@/src/services/api/trade/get-pending-trades.api";
import type { PendingTradeOrder, SubscribeToTradeEvents } from "@/src/services/api/trade/trade.types";
import { createPendingOrders } from "../positions/pendingOrders";

type PendingTradesLoad = {
  accountId: string;
  orders: PendingTradeOrder[];
  error?: string;
};

export function usePendingTrades(accountId: string | undefined, subscribeToTrades: SubscribeToTradeEvents) {
  const initialPending = useInitialData("pending");
  const [loaded, setLoaded] = useState<PendingTradesLoad>();
  const session = useRef<ReturnType<typeof createPendingOrders> | null>(null);
  const refresh = useCallback(() => { void session.current?.refresh(); }, []);
  const reconcile = useCallback((data: unknown) => {
    // A timeout or incomplete acknowledgement requires a fresh snapshot, never a command replay.
    if (session.current && !session.current.receive(data)) void session.current.refresh();
  }, []);

  useEffect(() => {
    if (!accountId) return;

    const pending = createPendingOrders(accountId, (signal) => initialPending() ?? getPendingTrades(signal), (orders, error) => {
      setLoaded({ accountId, orders, error });
    });
    session.current = pending;
    const unsubscribe = subscribeToTrades(event => {
      if (event.type === "reconnect") void pending.refresh();
      if (event.type === "pending" && event.order.account_id === accountId) reconcile(event.order);
    });
    void pending.refresh();
    return () => {
      session.current = null;
      unsubscribe();
      pending.dispose();
    };
  }, [accountId, subscribeToTrades, reconcile, initialPending]);

  const current = loaded?.accountId === accountId ? loaded : undefined;
  return {
    orders: current?.orders ?? [],
    error: current?.error,
    loading: Boolean(accountId && !current),
    refresh,
    reconcile,
  };
}
