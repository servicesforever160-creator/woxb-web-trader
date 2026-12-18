import { useEffect, useEffectEvent, useRef, useState } from "react";
import { closeTrade } from "@/src/services/api/trade/close-trade.api";
import { getOpenTrades } from "@/src/services/api/trade/get-open-trades.api";
import { openTrade, prepareOpenTrade } from "@/src/services/api/trade/open-trade.api";
import type { OpenTradeRequest, SubscribeToTradeEvents, Trade, TradeSocketEvent } from "@/src/services/api/trade/trade.types";
import { TRADE_PAGE_SIZE } from "./useLivePositions";
import { getBaseSymbol } from "../market-watch/symbols.data";
import { playTradeSound, prepareTradeAudio } from "../utils/tradeSound";
import {
  hasOpenTradeForAnotherAccount,
  loadOpenTrade,
  readOpenTradeBody,
  readTradeExecution,
  storeOpenTrade,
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
  const listening = useRef(false);
  const handledExecutions = useRef(new Set<string>());
  const openedTrades = useRef(new Set<string>());
  const executionsByTradeId = useRef(new Map<string, TradeExecution>());
  const earlyExecutions = useRef(new Map<string, TradeExecution>());
  const audio = useRef<ReturnType<typeof prepareTradeAudio> | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [submission, setSubmission] = useState(() => loadOpenTrade(accountId));
  const submissionRef = useRef(submission);
  const [openFeedback, setOpenFeedback] = useState<OpenFeedback>();

  function remember(next: PendingOpenTrade | null) {
    submissionRef.current = next;
    storeOpenTrade(accountId, next);
    setSubmission(next);
  }

  function finishOpen(execution: TradeExecution, confirmedTrade?: Trade) {
    if (execution.success && execution.tradeId && !openedTrades.current.has(execution.tradeId)) {
      onConfirmedOpen(confirmedTrade, execution.tradeId);
    }
    if (!execution.success) handledExecutions.current.add(execution.orderLinkId);
    openedTrades.current.clear();
    executionsByTradeId.current.clear();
    earlyExecutions.current.clear();
    remember(null);
    setOpenFeedback({ success: execution.success, message: execution.message });
    if (execution.success && audio.current) void playTradeSound(audio.current);
  }

  const onTradeEvent = useEffectEvent(async (event: TradeSocketEvent, signal: AbortSignal) => {
    if (!isRealAccount) return;

    const current = submissionRef.current;
    const original = current && readOpenTradeBody(current.body);
    if (event.type === "open") {
      const { trade } = event;
      if (!original || !trade?.id || !matchesOpenTrade(trade, original)) return;

      openedTrades.current.add(trade.id);
      const execution = executionsByTradeId.current.get(trade.id);
      if (execution) finishOpen(execution);
      return;
    }

    if (event.type !== "execution") return;

    const execution = readTradeExecution(event.payload);
    if (!execution || !original || !current) return;

    if (execution.orderLinkId === (current.orderLinkId ?? current.key)) {
      finishOpen(execution);
      return;
    }

    if (current.orderLinkId) return;

    if (!execution.success) {
      if (handledExecutions.current.has(execution.orderLinkId)) return;
      // Some accepted submissions have no order link ID in the HTTP response.
      if (current.phase === "pending") {
        finishOpen(execution);
        return;
      }
    }

    if (current.phase === "sending") {
      earlyExecutions.current.set(execution.orderLinkId, execution);
    }

    if (!execution.tradeId || handledExecutions.current.has(execution.orderLinkId)) return;

    handledExecutions.current.add(execution.orderLinkId);
    if (openedTrades.current.has(execution.tradeId)) {
      finishOpen(execution);
      return;
    }

    executionsByTradeId.current.set(execution.tradeId, execution);
    const trade = await findOpenPosition(execution.tradeId, signal);
    if (!signal.aborted && submissionRef.current?.key === current.key
      && !submissionRef.current.orderLinkId
      && trade && matchesOpenTrade(trade, original)) {
      finishOpen(execution, trade);
    }
  });

  useEffect(() => {
    const controller = new AbortController();
    const unsubscribe = subscribeToTrades((event) => { void onTradeEvent(event, controller.signal); });
    listening.current = true;

    return () => {
      listening.current = false;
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
    remember({ ...next, phase: "sending" });
    audio.current = prepareTradeAudio();

    try {
      const result = await openTrade(next);
      if (!listening.current || submissionRef.current?.key !== next.key) return;

      if (result.success && isRealAccount) {
        const orderLinkId = result.data?.order_link_id || next.orderLinkId;
        const execution = orderLinkId
          ? earlyExecutions.current.get(orderLinkId)
          : [...earlyExecutions.current.values()].find((event) => !event.success);
        if (execution) {
          finishOpen(execution);
        } else {
          remember({ ...next, orderLinkId, phase: "pending" });
        }
      } else if (!result.success && result.outcomeUnknown) {
        remember({ ...next, phase: "uncertain" });
      } else {
        openedTrades.current.clear();
        executionsByTradeId.current.clear();
        remember(null);
        setOpenFeedback({ success: result.success, message: result.message });
        if (result.success) {
          const { data } = result;
          onConfirmedOpen(data && typeof data === "object" && "id" in data ? data : undefined);
        }
        if (result.success && audio.current) void playTradeSound(audio.current);
      }
    } finally {
      earlyExecutions.current.clear();
      busyRef.current = false;
      setBusy(false);
    }
  }

  function open(payload: OpenTradeRequest) {
    if (payload.account_id !== accountId) return;

    const current = submissionRef.current;
    if (current?.phase === "pending" || current?.phase === "sending") return;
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
    const current = submissionRef.current;
    if (current?.phase === "uncertain" && canSubmit()) void sendOpen(current);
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

  return { busy, open, close, retryOpen, openFeedback, openPhase: submission?.phase };
}
