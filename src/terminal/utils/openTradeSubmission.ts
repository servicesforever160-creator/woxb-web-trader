import type { OpenTradeRequest, OpenTradeSubmission } from "@/src/services/api/trade/trade.types";

export type PendingOpenTrade = OpenTradeSubmission & {
  phase: "sending" | "uncertain" | "pending";
  orderLinkId?: string;
  tradeId?: string;
};

const STORAGE_KEY = "webtrader:open-trade";

export function getActiveSubmission(orders: PendingOpenTrade[]) {
  return orders.find(order => order.phase !== "pending");
}

export function matchExecution(orders: PendingOpenTrade[], execution: { orderLinkId: string; tradeId?: string }) {
  return orders.find(order => (order.orderLinkId ?? order.key) === execution.orderLinkId)
    ?? orders.find(order => !order.orderLinkId && order.tradeId && order.tradeId === execution.tradeId);
}

export function readOpenTradeBody(body: string): OpenTradeRequest | undefined {
  try {
    const payload = JSON.parse(body);
    if (
      typeof payload?.account_id === "string"
      && typeof payload.symbol === "string"
      && (payload.type === "Buy" || payload.type === "Sell")
      && Number.isFinite(payload.lots)
    ) return payload;
  } catch {
    return undefined;
  }
}

function readStoredOpenTrades(): PendingOpenTrade[] {
  if (typeof window === "undefined") return [];

  try {
    const stored = sessionStorage.getItem(STORAGE_KEY);
    if (!stored) return [];
    const parsed = JSON.parse(stored);
    // Older sessions stored just one order. An interrupted send must reuse its key.
    const orders: PendingOpenTrade[] = [];
    for (const item of Array.isArray(parsed) ? parsed : [parsed]) {
      if (typeof item?.key !== "string" || !item.key || typeof item.body !== "string"
        || !readOpenTradeBody(item.body)) continue;
      orders.push({
        key: item.key,
        body: item.body,
        phase: item.phase === "pending" ? "pending" : "uncertain",
        orderLinkId: typeof item.orderLinkId === "string" && item.orderLinkId ? item.orderLinkId : undefined,
        tradeId: typeof item.tradeId === "string" && item.tradeId ? item.tradeId : undefined,
      });
    }
    return orders;
  } catch {
    return [];
  }
}

export function loadOpenTrades(accountId?: string) {
  return readStoredOpenTrades().filter(item => readOpenTradeBody(item.body)?.account_id === accountId);
}

export function hasOpenTradeForAnotherAccount(accountId?: string) {
  return readStoredOpenTrades().some(item => readOpenTradeBody(item.body)?.account_id !== accountId);
}

export function storeOpenTrades(accountId: string | undefined, submissions: PendingOpenTrade[]) {
  if (!accountId) return;

  try {
    const others = readStoredOpenTrades().filter(item => readOpenTradeBody(item.body)?.account_id !== accountId);
    const orders = [...others, ...submissions];
    if (orders.length) sessionStorage.setItem(STORAGE_KEY, JSON.stringify(orders));
    else sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // The active form still retains the submission when browser storage is unavailable.
  }
}

export function readTradeExecution(payload: unknown, accountId?: string) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return;

  const event = payload as Record<string, unknown>;
  if (
    event.action !== "open"
    || (accountId && event.account_id && event.account_id !== accountId)
    || typeof event.order_link_id !== "string"
    || !event.order_link_id
    || typeof event.status !== "string"
    || typeof event.requested_quantity !== "string"
    || typeof event.filled_quantity !== "string"
    || !event.filled_quantity.trim()
  ) return;

  const status = event.status.toUpperCase();
  if (!["FILLED", "CANCELLED", "REJECTED", "EXPIRED"].includes(status)) return;

  const requested = Number(event.requested_quantity);
  const filled = Number(event.filled_quantity);
  if (!Number.isFinite(requested) || !Number.isFinite(filled) || requested <= 0 || filled < 0 || filled > requested) return;

  const tradeId = typeof event.trade_id === "string" ? event.trade_id : undefined;
  if (filled > 0 && !tradeId) return;
  if (status === "FILLED" && filled !== requested) return;

  const message = filled === 0
    ? `Trade ${status.toLowerCase()} with no fills.`
    : filled < requested
      ? `Trade partially filled (${event.filled_quantity} of ${event.requested_quantity}).`
      : "Trade executed.";

  return {
    success: filled > 0,
    fullyFilled: filled === requested,
    message,
    tradeId,
    orderLinkId: event.order_link_id,
  };
}
