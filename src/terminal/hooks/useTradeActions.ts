import { useEffect, useEffectEvent, useRef, useState } from "react";
import { closeTrade } from "@/src/services/api/trade/close-trade.api";
import { getOpenTrades } from "@/src/services/api/trade/get-open-trades.api";
import { openTrade, prepareOpenTrade } from "@/src/services/api/trade/open-trade.api";
import type { OpenTradeRequest, SubscribeToTradeEvents, Trade, TradeSocketEvent } from "@/src/services/api/trade/trade.types";
import { TRADE_PAGE_SIZE } from "./useLivePositions";
import { getBaseSymbol } from "../market-watch/symbols.data";
import { playTradeSound, prepareTradeAudio } from "../utils/tradeSound";
import {
  getActiveSubmission,
  hasOpenTradeForAnotherAccount,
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
    if (execution.success && current.phase !== "pending") setAcceptedKey(order.key);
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

    // Wait for the HTTP response before falling back to a position match.
    if (getActiveSubmission(orders)?.phase === "sending") {
      earlyExecutions.current.set(execution.orderLinkId, execution);
      return;
    }

    const candidates = orders.filter(item => !item.orderLinkId && !item.tradeId);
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
    busyRef.current = true;
    setBusy(true);
    setOpenFeedback(undefined);
    remember(next.key, { ...next, phase: "sending" });
    audio.current = prepareTradeAudio();

    try {
      const result = await openTrade(next);
      if (!listening.current || !submissionsRef.current.some(item => item.key === next.key)) return;

      if (result.success && isRealAccount) {
        const orderLinkId = result.data?.order_link_id || next.orderLinkId;
        const tradeId = result.data && typeof result.data === "object" && "id" in result.data ? result.data.id : next.tradeId;
        remember(next.key, { ...next, orderLinkId, tradeId, phase: "pending" });
        setAcceptedKey(next.key);
      } else if (!result.success && result.outcomeUnknown) {
        remember(next.key, { ...next, phase: "uncertain" });
      } else {
        remember(next.key);
        setOpenFeedback({ success: result.success, message: result.message });
        if (result.success) {
          setAcceptedKey(next.key);
          const { data } = result;
          onConfirmedOpen(data && typeof data === "object" && "id" in data ? data : undefined);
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
      busyRef.current = false;
      setBusy(false);
    }
  }

  function open(payload: OpenTradeRequest) {
    if (payload.account_id !== accountId) return;

    const current = getActiveSubmission(submissionsRef.current);
    if (current?.phase === "sending") return;
    if (current?.phase === "uncertain") {
      setOpenFeedback({ success: false, message: "Retry the original order before placing a new one." });
      return;
    }
    if (busyRef.current) {
      setOpenFeedback({ success: false, message: "A trade request is already in progress." });
      return;
    }
    if (!canSubmit()) return;

    if (hasOpenTradeForAnotherAccount(accountId)) {
      setOpenFeedback({ success: false, message: "An order for another account is still awaiting an outcome in this tab." });
      return;
    }

    void sendOpen({ ...prepareOpenTrade(payload), phase: "sending" });
  }

  function retryOpen() {
    const current = submissionsRef.current.find(item => item.phase === "uncertain");
    if (current && canSubmit()) void sendOpen(current);
  }

  async function close(tradeId: string) {
    if (busyRef.current) return { success: false, message: "A trade request is already in progress." };

    busyRef.current = true;
    setBusy(true);
    const closeAudio = prepareTradeAudio();

    try {
      const result = await closeTrade({ trade_id: tradeId });
      if (result.success) void playTradeSound(closeAudio);
      return result;
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }

  const activeSubmission = getActiveSubmission(submissions);
  const pendingCount = submissions.filter(item => item.phase === "pending").length;
  return { busy, open, close, retryOpen, openFeedback, activeSubmission, submissions, pendingCount, acceptedKey };
}
