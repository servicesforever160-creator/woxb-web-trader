import { useInitialData } from "@/src/terminal/initialData";
import { useEffect, useRef, useState } from "react";
import { getOpenTrades } from "@/src/services/api/trade/get-open-trades.api";
import { updateTradeProtection } from "@/src/services/api/trade/update-trade-protection.api";
import type { PricedTrade } from "../positions/positionMark";
import type { SubscribeToTradeEvents, Trade, ProtectionChange, TradeSocketEvent } from "@/src/services/api/trade/trade.types";

type TradeChange = Extract<TradeSocketEvent, { trade: Trade }>;

function applyTradeChange(positions: Map<string, Trade>, { type, trade }: TradeChange, receivedAt: number) {
  if (type === "close") {
    positions.delete(trade.id);
  } else {
    // Price/P&L updates can omit the existing entry or protection fields.
    const previous = positions.get(trade.id);
    const merged: PricedTrade = { ...previous, ...trade };
    if (Number(trade.current_price) > 0) {
      merged.priceReceivedAt = receivedAt;
      // A price-only update must not move the baseline of the last reported P/L.
      merged.pnlSnapshot ??= { receivedAt: 0, price: Number(previous?.current_price) };
    }
    if (trade.pnl != null && String(trade.pnl).trim()) {
      merged.pnlSnapshot = { receivedAt, price: Number(trade.current_price) };
    }
    if (merged.symbol && Number(merged.open_price) > 0 && Number(merged.lots) > 0) {
      positions.set(trade.id, merged);
    }
  }
}

export const TRADE_PAGE_SIZE = 10;

export function useLivePositions(accountId: string | undefined, subscribeToTrades: SubscribeToTradeEvents) {
  const [positions, setPositions] = useState(() => new Map<string, Trade>());
  const [closed, setClosed] = useState(() => new Map<string, Trade>());
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const [reconnects, setReconnects] = useState(0);
  const sessionRef = useRef<{
    controller: AbortController;
    pending: Set<string>;
    confirmedOpen: (trade?: Trade, id?: string) => void;
    applyProtection: (id: string, levels: Pick<Trade, "stop_loss" | "take_profit">) => void;
  } | null>(null);

  const initialPositions = useInitialData("positions");

  useEffect(() => {
    if (!accountId) return;

    const controller = new AbortController();
    const closedIds = new Set<string>();
    const changesDuringLoad: ((positions: Map<string, Trade>) => void)[] = [];
    let request: AbortController | undefined;

    function applyChange(change: (positions: Map<string, Trade>) => void) {
      if (request) changesDuringLoad.push(change);
      setPositions((current) => {
        const next = new Map(current);
        change(next);
        return next;
      });
    }

    sessionRef.current = {
      controller,
      pending: new Set(),
      confirmedOpen: (trade, id) => {
        if (id && closedIds.has(id)) return;
        if (trade?.id && trade.symbol && Number(trade.open_price) > 0 && Number(trade.lots) > 0 && !trade.close_time) {
          if (closedIds.has(trade.id) || (trade.account_id && trade.account_id !== accountId)) return;
          // An earlier socket event may already contain a newer fill or P/L.
          applyChange(current => current.set(trade.id, { ...trade, ...current.get(trade.id) }));
        } else {
          // Some execution acknowledgements contain only the order or trade ID.
          void loadPositions(true);
        }
      },
      applyProtection: (id, levels) => applyChange((current) => {
        const trade = current.get(id);
        if (trade) current.set(id, { ...trade, ...levels });
      }),
    };

    async function loadPositions(addMissingOnly = false) {
      if (addMissingOnly && request) {
        // Do not discard updates queued for the initial load or reconnect.
        refreshAfterLoad = true;
        return;
      }
      request?.abort();
      request = new AbortController();
      const { signal } = request;
      changesDuringLoad.length = 0;
      const snapshot = new Map<string, Trade>();

      for (let page = 1; ; page++) {
        const result = await (page === 1 && !addMissingOnly ? initialPositions() : undefined)
          ?? await getOpenTrades(page, TRADE_PAGE_SIZE, signal);
        if (signal.aborted) return;

        if (!result.success || !Array.isArray(result.data?.data) || !result.data.pagination) {
          request = undefined;
          changesDuringLoad.length = 0;
          setError(result.success ? "The trade list response is incomplete." : result.message);
          setReady(true);
          flushRefresh();
          return;
        }

        for (const trade of result.data.data) {
          if ((!trade.account_id || trade.account_id === accountId) && !closedIds.has(trade.id)) {
            snapshot.set(trade.id, trade);
          }
        }
        if (!result.data.pagination.hasNextPage || page >= result.data.pagination.totalPages) break;
      }

      for (const change of changesDuringLoad) change(snapshot);
      request = undefined;
      changesDuringLoad.length = 0;
      setPositions(current => {
        if (!addMissingOnly) return snapshot;
        const merged = new Map(snapshot);
        for (const [id, trade] of current) {
          merged.set(id, { ...snapshot.get(id), ...trade });
        }
        return merged;
      });
      setError("");
      setReady(true);
      flushRefresh();
    }

    let refreshAfterLoad = false;
    function flushRefresh() {
      if (!refreshAfterLoad) return;
      refreshAfterLoad = false;
      void loadPositions(true);
    }

    const unsubscribe = subscribeToTrades((event) => {
      if (event.type === "pending" || event.type === "price-alert") return;

      if (event.type === "execution") {
        const payload = event.payload;
        if (!payload || typeof payload !== "object" || !("action" in payload) || payload.action !== "close"
          || !("trade_id" in payload)) return;
        const id = payload.trade_id;
        if (typeof id !== "string" || closedIds.has(id)) return;
        const sl = "last_stop_loss_fill" in payload && payload.last_stop_loss_fill;
        const tp = "last_take_profit_fill" in payload && payload.last_take_profit_fill;
        const fills: Pick<Trade, "last_stop_loss_fill" | "last_take_profit_fill"> = {};
        if (sl === "unfilled" || sl === "partial") fills.last_stop_loss_fill = sl;
        if (tp === "unfilled" || tp === "partial") fills.last_take_profit_fill = tp;
        if (!fills.last_stop_loss_fill && !fills.last_take_profit_fill) return;
        applyChange(current => {
          const trade = current.get(id);
          if (trade) current.set(id, { ...trade, ...fills });
        });
        return;
      }

      if (event.type === "reconnect") {
        setReconnects((current) => current + 1);
        void loadPositions();
        return;
      }

      const { trade } = event;
      if (trade?.account_id !== accountId || !trade.id) return;
      if (event.type !== "close" && closedIds.has(trade.id)) return;

      if (event.type === "close") {
        closedIds.add(trade.id);
        setClosed((current) => new Map(current).set(trade.id, trade));
      }

      const receivedAt = performance.now();
      applyChange((current) => applyTradeChange(current, event, receivedAt));
    });
    void loadPositions();

    return () => {
      sessionRef.current = null;
      controller.abort();
      request?.abort();
      unsubscribe();
    };
  }, [accountId, subscribeToTrades, initialPositions]);

  async function changeProtection(change: ProtectionChange) {
    const id = change.trade_id;
    const session = sessionRef.current;
    if (!session || !positions.has(id)) return "This position is no longer available.";
    if (session.pending.has(id)) return "A change is already in progress.";

    session.pending.add(id);
    const { signal } = session.controller;

    try {
      const result = await updateTradeProtection(change, signal);
      if (!result.success) return result.message || "Could not modify the position.";
      const { data } = result;
      if (signal.aborted || data?.trade_id !== id ||
          (change.stop_loss !== undefined && !(Number(data.stop_loss) > 0)) ||
          (change.take_profit !== undefined && !(Number(data.take_profit) > 0))) {
        return "The new levels could not be confirmed. Check your open positions.";
      }
      session.applyProtection(id, {
        ...(change.stop_loss !== undefined && { stop_loss: data.stop_loss }),
        ...(change.take_profit !== undefined && { take_profit: data.take_profit }),
      });
      return null;
    } finally {
      session.pending.delete(id);
    }
  }

  function confirmedOpen(trade?: Trade, id?: string) {
    sessionRef.current?.confirmedOpen(trade, id);
  }

  return { positions, closed, ready, error, reconnects, changeProtection, confirmedOpen };
}
