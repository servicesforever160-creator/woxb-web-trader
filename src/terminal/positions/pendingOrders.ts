import type { getPendingTrades } from "@/src/services/api/trade/get-pending-trades.api";
import type { PendingTradeOrder } from "@/src/services/api/trade/trade.types";

type Orders = Map<string, PendingTradeOrder>;

function isOrder(value: unknown): value is PendingTradeOrder {
  const order = value as Partial<PendingTradeOrder> | null;
  return order?.order_type === "pending" && typeof order.id === "string" && !!order.id
    && typeof order.account_id === "string" && typeof order.symbol === "string"
    && (order.type === "Buy" || order.type === "Sell")
    && (order.pending_type === "limit" || order.pending_type === "stop")
    && (order.status === "pending" || order.status === "filled" || order.status === "cancelled")
    && Number(order.lots) > 0 && Number(order.entry_price) > 0;
}

// One account owns the snapshot, socket events and command acknowledgements.
export function createPendingOrders(
  accountId: string,
  load: typeof getPendingTrades,
  publish: (orders: PendingTradeOrder[], error?: string) => void,
) {
  let orders: Orders = new Map();
  const finished = new Set<string>();
  let request: AbortController | undefined;
  const duringLoad: Orders = new Map();
  let error: string | undefined;

  function emit() {
    publish([...orders.values()].sort((a, b) =>
      Date.parse(b.created_at) - Date.parse(a.created_at) || b.id.localeCompare(a.id)), error);
  }

  function put(target: Orders, order: PendingTradeOrder) {
    if (finished.has(order.id)) return false;
    if (order.status !== "pending") {
      finished.add(order.id);
      return target.delete(order.id);
    }
    const previous = target.get(order.id);
    if (previous && Date.parse(previous.updated_at) > Date.parse(order.updated_at)) return false;
    target.set(order.id, order);
    return true;
  }

  function receive(value: unknown) {
    if (!isOrder(value) || value.account_id !== accountId) return false;
    if (put(orders, value)) {
      if (request) duringLoad.set(value.id, value);
      emit();
    }
    return true;
  }

  async function refresh() {
    request?.abort();
    request = new AbortController();
    const { signal } = request;
    duringLoad.clear();
    const result = await load(signal);
    if (signal.aborted) return;
    request = undefined;
    if (!result.success || !Array.isArray(result.data) || !result.data.every(isOrder)) {
      error = result.success ? "The pending orders response is incomplete." : result.message;
    } else {
      const snapshot: Orders = new Map();
      for (const order of result.data) {
        if (order.account_id === accountId) put(snapshot, order);
      }
      // A slower GET must not undo an order received while the list was loading.
      for (const order of duringLoad.values()) put(snapshot, order);
      orders = snapshot;
      error = undefined;
    }
    duringLoad.clear();
    emit();
  }

  return { refresh, receive, dispose: () => request?.abort() };
}
