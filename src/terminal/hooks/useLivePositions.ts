import { useEffect, useRef, useState } from "react";
import { getOpenTrades } from "@/src/services/api/trade/get-open-trades.api";
import { updateTradeProtection } from "@/src/services/api/trade/update-trade-protection.api";
import type { SubscribeToTradeEvents, Trade, TradeProtectionLevel, TradeSocketEvent } from "@/src/services/api/trade/trade.types";

type TradeChange = Extract<TradeSocketEvent, { trade: Trade }>;

function applyTradeChange(positions: Map<string, Trade>, { type, trade }: TradeChange) {
  if (type === "close") {
    positions.delete(trade.id);
  } else {
    positions.set(trade.id, trade);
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
    applyProtection: (id: string, level: TradeProtectionLevel, value: string | null) => void;
  } | null>(null);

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
      applyProtection: (id, level, value) => applyChange((current) => {
        const trade = current.get(id);
        if (trade) current.set(id, { ...trade, [level]: value });
      }),
    };

    async function loadPositions() {
      request?.abort();
      request = new AbortController();
      const { signal } = request;
      changesDuringLoad.length = 0;
      const snapshot = new Map<string, Trade>();

      for (let page = 1; ; page++) {
        const result = await getOpenTrades(page, TRADE_PAGE_SIZE, signal);
        if (signal.aborted) return;

        if (!result.success || !Array.isArray(result.data?.data) || !result.data.pagination) {
          request = undefined;
          changesDuringLoad.length = 0;
          setError(result.success ? "The trade list response is incomplete." : result.message);
          setReady(true);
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
      setPositions(snapshot);
      setError("");
      setReady(true);
    }

    const unsubscribe = subscribeToTrades((event) => {
      if (event.type === "execution") return;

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

      applyChange((current) => applyTradeChange(current, event));
    });
    void loadPositions();

    return () => {
      sessionRef.current = null;
      controller.abort();
      request?.abort();
      unsubscribe();
    };
  }, [accountId, subscribeToTrades]);

  async function changeProtection(id: string, level: TradeProtectionLevel, price: number) {
    const session = sessionRef.current;
    if (!session || session.pending.has(id) || !positions.has(id)) return;

    session.pending.add(id);
    const { signal } = session.controller;

    try {
      const result = await updateTradeProtection(
        level === "stop_loss" ? { trade_id: id, stop_loss: price } : { trade_id: id, take_profit: price },
        signal,
      );
      if (result.success && !signal.aborted && result.data?.trade_id === id) {
        session.applyProtection(id, level, result.data[level]);
      }
    } finally {
      session.pending.delete(id);
    }
  }

  return { positions, closed, ready, error, reconnects, changeProtection };
}
