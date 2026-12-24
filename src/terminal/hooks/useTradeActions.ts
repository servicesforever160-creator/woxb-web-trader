import { useEffect, useEffectEvent, useRef, useState } from "react";
import { getOpenTrades } from "@/src/services/api/trade/get-open-trades.api";
import { prepareOpenTrade } from "@/src/services/api/trade/open-trade.api";
import type { ChangePendingOrder, OpenTradeRequest, SubscribeToTradeEvents, Trade, TradeSocketEvent } from "@/src/services/api/trade/trade.types";
import { isViewMode } from "@/src/services/api/core/client";
import { closeTrade } from "@/src/services/socket/trade/close-trade.socket";
import { openTrade } from "@/src/services/socket/trade/open-trade.socket";
import { TRADE_PAGE_SIZE } from "./useLivePositions";
import { usePendingTrades } from "./usePendingTrades";
import { getBaseSymbol } from "../market-watch/symbols.data";
import { playTradeSound, prepareTradeAudio } from "../utils/tradeSound";
import {
  getActiveSubmission,
  loadOpenTrades,
  matchExecution,
  readOpenTradeBody,
  readTradeExecution,
  storeOpenTrades,
} from "../utils/openTradeSubmission";
import type { PendingOpenTrade } from "../utils/openTradeSubmission";

type OpenFeedback = { success: boolean; message: string };
type TradeExecution = NonNullable<ReturnType<typeof readTradeExecution>>;

function matchesOpenTrade(trade: Trade, request: OpenTradeRequest) {
  return trade.account_id === request.account_id
    && trade.type === request.type
    && typeof trade.symbol === "string"
    && getBaseSymbol(trade.symbol) === getBaseSymbol(request.symbol);
}

async function findOpenPosition(tradeId: string, signal: AbortSignal) {
  for (let page = 1; ; page++) {
    const result = await getOpenTrades(page, TRADE_PAGE_SIZE, signal);
    if (signal.aborted || !result.success || !Array.isArray(result.data?.data)) return;

    const trade = result.data.data.find(({ id }) => id === tradeId);
    if (trade) return trade;
    const pagination = result.data.pagination;
    if (!pagination?.hasNextPage || page >= pagination.totalPages) return;
  }
}

type TradeActionsOptions = {
  accountId?: string;
  onConfirmedOpen: (trade?: Trade, id?: string) => void;
  isRealAccount: boolean;
  subscribeToTrades: SubscribeToTradeEvents;
  isTradeSocketConnected: () => boolean;
};

export function useTradeActions({
  accountId,
  onConfirmedOpen,
  isRealAccount,
  subscribeToTrades,
  isTradeSocketConnected,
}: TradeActionsOptions) {
  const busyRef = useRef(false);
  const newOpenKey = useRef<string | undefined>(undefined);
  const listening = useRef<AbortSignal | null>(null);
  const handledExecutions = useRef(new Set<string>());
  const openedTrades = useRef(new Map<string, Trade>());
  const executionsByTradeId = useRef(new Map<string, { execution: TradeExecution; candidates: PendingOpenTrade[] }>());
  const earlyExecutions = useRef(new Map<string, TradeExecution>());
  const audio = useRef<ReturnType<typeof prepareTradeAudio> | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [submissions, setSubmissions] = useState(() => loadOpenTrades(accountId));
  const submissionsRef = useRef(submissions);
  const [acceptedKey, setAcceptedKey] = useState<string>();
  const [openFeedback, setOpenFeedback] = useState<OpenFeedback>();
  const pendingTrades = usePendingTrades(accountId, subscribeToTrades);
  const closeKeys = useRef(new Map<string, string>());

  function remember(key: string, next?: PendingOpenTrade) {
    const orders = submissionsRef.current.filter(item => item.key !== key);
    if (next) orders.push(next);
    submissionsRef.current = orders;
    storeOpenTrades(accountId, orders);
    setSubmissions(orders);
    if (!orders.length) {
      openedTrades.current.clear();
      executionsByTradeId.current.clear();
    }
  }

  function finishOpen(order: PendingOpenTrade, execution: TradeExecution, confirmedTrade?: Trade) {
    const current = submissionsRef.current.find(item => item.key === order.key);
    if (!current || ((current.orderLinkId || current.tradeId) && !matchExecution([current], execution))) return;
    handledExecutions.current.add(execution.orderLinkId);
    if (execution.success && execution.tradeId && !openedTrades.current.has(execution.tradeId)) {
      onConfirmedOpen(confirmedTrade, execution.tradeId);
    }
    if (execution.tradeId) {
      openedTrades.current.delete(execution.tradeId);
      executionsByTradeId.current.delete(execution.tradeId);
    }
    remember(order.key);
    if (execution.success && newOpenKey.current === order.key) setAcceptedKey(order.key);
    const request = readOpenTradeBody(order.body);
    const label = request ? `${request.type} ${request.symbol} (${request.lots} lots) · ` : "";
    setOpenFeedback({ success: execution.success, message: label + execution.message });
    if (execution.success && audio.current) void playTradeSound(audio.current);
  }

  function matchPosition(execution: TradeExecution, candidates: PendingOpenTrade[], trade: Trade) {
    const matches = candidates.filter(item => {
      const request = readOpenTradeBody(item.body);
      return request && matchesOpenTrade(trade, request)
        && (!execution.fullyFilled || !(Number(trade.lots) > 0) || Number(trade.lots) === request.lots);
    });
    if (matches.length === 1) finishOpen(matches[0], execution, trade);
  }

  async function resolveExecution(execution: TradeExecution, signal: AbortSignal) {
    const orders = submissionsRef.current;
    if (!orders.length || handledExecutions.current.has(execution.orderLinkId)) return;
    const exact = matchExecution(orders, execution);
    if (exact) {
      finishOpen(exact, execution);
      return;
    }

    // Wait for the command acknowledgement before falling back to a position match.
    if (getActiveSubmission(orders)?.phase === "sending") {
      earlyExecutions.current.set(execution.orderLinkId, execution);
      return;
    }

    const candidates = orders.filter(item =>
      !item.orderLinkId && !item.tradeId && readOpenTradeBody(item.body)?.order_type !== "pending",
    );
    if (!candidates.length) return;
    handledExecutions.current.add(execution.orderLinkId);
    if (!execution.success) {
      if (candidates.length === 1 && candidates[0].phase === "pending") finishOpen(candidates[0], execution);
      return;
    }

    if (!execution.tradeId) return;
    const opened = openedTrades.current.get(execution.tradeId);
    if (opened) {
      matchPosition(execution, candidates, opened);
      return;
    }

    executionsByTradeId.current.set(execution.tradeId, { execution, candidates });
    const trade = await findOpenPosition(execution.tradeId, signal);
    if (!signal.aborted && trade && executionsByTradeId.current.delete(execution.tradeId)) {
      matchPosition(execution, candidates, trade);
    }
  }

  const onTradeEvent = useEffectEvent((event: TradeSocketEvent, signal: AbortSignal) => {
    if (!isRealAccount || !submissionsRef.current.length) return;
    if (event.type === "open") {
      const { trade } = event;
      if (!trade?.id || trade.account_id !== accountId) return;
      openedTrades.current.set(trade.id, trade);
      const waiting = executionsByTradeId.current.get(trade.id);
      if (waiting) {
        executionsByTradeId.current.delete(trade.id);
        matchPosition(waiting.execution, waiting.candidates, trade);
      }
    } else if (event.type === "execution") {
      const execution = readTradeExecution(event.payload, accountId);
      if (execution) void resolveExecution(execution, signal);
    }
  });

  useEffect(() => {
    const controller = new AbortController();
    const unsubscribe = subscribeToTrades((event) => { void onTradeEvent(event, controller.signal); });
    listening.current = controller.signal;

    return () => {
      listening.current = null;
      controller.abort();
      unsubscribe();
    };
  }, [subscribeToTrades]);

  function canSubmit() {
    if (busyRef.current) return false;
    if (!listening.current || !isTradeSocketConnected()) {
      setOpenFeedback({ success: false, message: "Waiting for the trade connection. Try again once connected." });
      return false;
    }
    return true;
  }

  async function sendOpen(next: PendingOpenTrade) {
    const request = readOpenTradeBody(next.body);
    const isPendingOrder = request?.order_type === "pending";
    busyRef.current = true;
    newOpenKey.current = next.phase === "sending" ? next.key : undefined;
    setBusy(true);
    setOpenFeedback(undefined);
    remember(next.key, { ...next, phase: "sending" });
    audio.current = prepareTradeAudio();

    try {
      const result = await openTrade(next);
      if (!listening.current || !submissionsRef.current.some(item => item.key === next.key)) return;

      if (isPendingOrder && (result.success || result.outcomeUnknown)) {
        pendingTrades.reconcile(result.success ? result.data : null);
      }

      if (result.success && isRealAccount && !isPendingOrder) {
        const orderLinkId = result.data?.order_link_id || next.orderLinkId;
        const tradeId = result.data && typeof result.data === "object" && "id" in result.data ? result.data.id : next.tradeId;
        remember(next.key, { ...next, orderLinkId, tradeId, phase: "pending" });
        if (newOpenKey.current === next.key) setAcceptedKey(next.key);
      } else if (!result.success && result.outcomeUnknown) {
        remember(next.key, { ...next, phase: "uncertain" });
      } else {
        remember(next.key);
        if (result.success) {
          if (newOpenKey.current === next.key) setAcceptedKey(next.key);
          const { data } = result;
          if (!isPendingOrder) {
            onConfirmedOpen(data && "open_price" in data ? data : undefined);
          }
        }
        if (result.success && audio.current) void playTradeSound(audio.current);
      }
    } finally {
      if (listening.current) {
        for (const execution of earlyExecutions.current.values()) {
          void resolveExecution(execution, listening.current);
        }
      }
      earlyExecutions.current.clear();
      newOpenKey.current = undefined;
      busyRef.current = false;
      setBusy(false);
    }
  }

  function open(payload: OpenTradeRequest) {
    if (payload.account_id !== accountId) return;

    if (busyRef.current) {
      setOpenFeedback({ success: false, message: "A trade request is already in progress." });
      return;
    }
    if (!canSubmit()) return;

    void sendOpen({ ...prepareOpenTrade(payload), phase: "sending" });
  }

  function retryOpen(key: string) {
    const current = submissionsRef.current.find(item => item.key === key && item.phase === "uncertain");
    if (current && canSubmit()) void sendOpen(current);
  }

  const changePending: ChangePendingOrder = async (order, prices) => {
    const current = pendingTrades.orders.find(item => item.id === order.id);
    if (isViewMode() || !accountId || order.account_id !== accountId || current?.status !== "pending"
      || current.updated_at !== order.updated_at) return "Reopen the pending order to review its latest prices.";
    if (busyRef.current) return "A trade request is already in progress.";
    const signal = listening.current;
    if (!signal || !isTradeSocketConnected()) return "Waiting for the trade connection.";

    // An edit targets the existing order. Keep new-order drafts and execution tracking separate.
    const request = prepareOpenTrade({
      account_id: accountId, symbol: current.symbol, type: current.type, lots: Number(current.lots),
      order_type: "pending", pending_order_id: current.id, pending_type: current.pending_type,
      comment: current.comment ?? undefined, ...prices,
    });
    busyRef.current = true;
    setBusy(true);
    try {
      const result = await openTrade(request);
      if (signal.aborted) return "The account changed. Check the pending orders.";
      if (!result.success && !result.outcomeUnknown) return result.message;
      const updated = result.success ? result.data : null;
      if (!updated || typeof updated !== "object" || !("entry_price" in updated)
        || updated.id !== current.id || updated.account_id !== accountId || typeof updated.symbol !== "string"
        || updated.order_type !== "pending" || updated.pending_type !== current.pending_type || updated.type !== current.type
        || getBaseSymbol(updated.symbol) !== getBaseSymbol(current.symbol) || Number(updated.lots) !== Number(current.lots)) {
        pendingTrades.refresh();
        return "Update unconfirmed. Check your pending orders before making another change.";
      }
      pendingTrades.reconcile(updated);
      if (updated.status !== "pending") return "This order is no longer pending.";
      if (Number(updated.entry_price) !== prices.entry_price || (Number(updated.take_profit) || 0) !== (prices.take_profit ?? 0)
        || (Number(updated.stop_loss) || 0) !== (prices.stop_loss ?? 0)) {
        return "The server returned different prices. Review your pending orders.";
      }
      return null;
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  async function close(tradeId: string, orderType: "market" | "pending" = "market") {
    if (busyRef.current) return { success: false, message: "A trade request is already in progress." };

    const submissionId = `${orderType}:${tradeId}`;
    const key = closeKeys.current.get(submissionId) ?? crypto.randomUUID();

    busyRef.current = true;
    setBusy(true);
    const closeAudio = prepareTradeAudio();

    try {
      const result = await closeTrade({ trade_id: tradeId, order_type: orderType }, key);
      if (result.outcomeUnknown) closeKeys.current.set(submissionId, key);
      else closeKeys.current.delete(submissionId);
      if (orderType === "pending" && (result.success || result.outcomeUnknown)) {
        pendingTrades.reconcile(result.success ? result.data : null);
      }
      if (result.success) void playTradeSound(closeAudio);
      return result;
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  const activeSubmission = getActiveSubmission(submissions);
  const pendingCount = submissions.filter(item => item.phase === "pending").length;
  return { busy, open, close, changePending, retryOpen, openFeedback, activeSubmission, submissions, pendingCount, acceptedKey, pendingTrades };
}
