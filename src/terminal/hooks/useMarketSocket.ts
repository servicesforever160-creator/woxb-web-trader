import { useCallback, useEffect, useRef, useState } from "react";
import {
  disconnectTradeSocket,
  getConnectedTradeSocket,
  getTradeSocket,
} from "@/src/services/socket/socket";
import type { Socket } from "socket.io-client";
import type { PendingTradeOrder, PriceAlertSocketPayload, SubscribeToTradeEvents, Trade, TradeSocketEvent } from "@/src/services/api/trade/trade.types";
import type { MarketQuotes, MarketQuoteSide, MarketTick } from "@/src/types/market";
import { getBaseSymbol } from "../market-watch/symbols.data";
import type { MarketSymbol } from "../market-watch/symbols.data";
import type { AccountUpdate } from "../topbar/types/account";

type TickListener = (tick: MarketTick) => void;

export type SubscribeToMarketTicks = (listener: TickListener) => () => void;

type SocketQuote = Omit<MarketTick, "price"> & {
  price?: number;
  bid?: number;
  ask?: number;
};

type MarketSnapshot =
  | (SocketQuote & { status: "available" })
  | { status: "unavailable"; symbol: string };

function finitePrice(price: number | undefined) {
  return typeof price === "number" && Number.isFinite(price) ? price : undefined;
}

function updateSide(previous: MarketQuoteSide | undefined, price: number | undefined, receivedAt: number): MarketQuoteSide | undefined {
  if (price === undefined || previous?.price === price) return previous;

  const direction = previous ? (price > previous.price ? "up" : "down") : undefined;
  return { price, direction, receivedAt };
}

export function useMarketSocket(symbols: MarketSymbol[], accountId?: string) {
  const [quotes, setQuotes] = useState<MarketQuotes>({});
  const [accountUpdate, setAccountUpdate] = useState<AccountUpdate>();
  const tradeSocketRef = useRef<Socket | null>(null);
  const listeners = useRef(new Set<TickListener>());
  const tradeListeners = useRef(new Set<(event: TradeSocketEvent) => void>());

  const subscribeToTicks = useCallback((listener: TickListener) => {
    const subscribers = listeners.current;
    subscribers.add(listener);
    return () => { subscribers.delete(listener); };
  }, []);

  const subscribeToTrades = useCallback<SubscribeToTradeEvents>((listener) => {
    const subscribers = tradeListeners.current;
    subscribers.add(listener);
    return () => { subscribers.delete(listener); };
  }, []);
  const isTradeSocketConnected = useCallback(() => getConnectedTradeSocket() !== null, []);

  useEffect(() => {
    const accessToken = sessionStorage.getItem("accessToken");
    if (!accessToken) return;

    const socket = getTradeSocket(accessToken);
    if (!socket) return;

    tradeSocketRef.current = socket;
    let connectedBefore = socket.connected;

    const publish = (event: TradeSocketEvent) => {
      for (const listener of tradeListeners.current) listener(event);
    };
    const onOpen = (trade: Trade) => publish({ type: "open", trade });
    const onPending = (order: PendingTradeOrder) => {
      if (order?.account_id === accountId) publish({ type: "pending", order });
    };
    const onUpdate = (trade: Trade) => publish({ type: "update", trade });
    const onExecution = (payload: unknown) => publish({ type: "execution", payload });
    const onAlert = (alert: PriceAlertSocketPayload | undefined) => {
      if (alert?.type === "price" && alert.reason === "price_alert") publish({ type: "price-alert", alert });
    };
    const onAccountUpdate = (update: AccountUpdate) => {
      if (accountId && update?.account_id === accountId) setAccountUpdate(update);
    };
    const onClose = (payload: { trade: Trade }) => {
      if (payload?.trade) publish({ type: "close", trade: payload.trade });
    };
    const onConnect = () => {
      if (connectedBefore) publish({ type: "reconnect" });
      connectedBefore = true;
    };

    socket.on("trade:open", onOpen);
    socket.on("trade:pending", onPending);
    socket.on("trade:update", onUpdate);
    socket.on("trade:close", onClose);
    socket.on("trade:execution", onExecution);
    socket.on("trade:alert", onAlert);
    socket.on("account:update", onAccountUpdate);
    socket.on("connect", onConnect);

    return () => {
      socket.off("trade:open", onOpen);
      socket.off("trade:pending", onPending);
      socket.off("trade:update", onUpdate);
      socket.off("trade:close", onClose);
      socket.off("trade:execution", onExecution);
      socket.off("trade:alert", onAlert);
      socket.off("account:update", onAccountUpdate);
      socket.off("connect", onConnect);
      tradeSocketRef.current = null;
      disconnectTradeSocket();
    };
  }, [accountId]);

  useEffect(() => {
    const socket = tradeSocketRef.current;
    if (!socket || !symbols.length) return;

    const accountSymbols = [...new Set(symbols.map(({ accountSymbol }) => accountSymbol))];
    const symbolsByKey = new Map(symbols.map(({ baseSymbol, symbol }) => [baseSymbol, symbol]));
    const latestTimes = new Map<string, number>();

    const subscribe = () => {
      socket.emit("market:subscribe", { symbols: accountSymbols });
    };

    const receivePrice = (tick: SocketQuote) => {
      if (typeof tick?.symbol !== "string") return;

      const symbol = symbolsByKey.get(getBaseSymbol(tick.symbol));
      if (!symbol) return;

      // Candle intervals are in seconds. Preserve sub-second ordering for millisecond feeds.
      const timestamp = tick.timestamp !== undefined && tick.timestamp >= 1e12
        ? tick.timestamp / 1000 : tick.timestamp;
      const ask = finitePrice(tick.ask);
      const bid = finitePrice(tick.bid) ?? (ask === undefined ? finitePrice(tick.price) : undefined);
      if (bid === undefined && ask === undefined) return;

      const latest = latestTimes.get(symbol);
      if (typeof timestamp !== "number" || !Number.isFinite(timestamp) || latest === undefined || timestamp >= latest) {
        if (typeof timestamp === "number" && Number.isFinite(timestamp)) {
          latestTimes.set(symbol, timestamp);
        }
        const receivedAt = performance.now();
        setQuotes((current) => {
          const previous = current[symbol];
          const nextBid = updateSide(previous?.bid, bid, receivedAt);
          const nextAsk = updateSide(previous?.ask, ask, receivedAt);
          if (previous?.bid === nextBid && previous?.ask === nextAsk) return current;

          return { ...current, [symbol]: { bid: nextBid, ask: nextAsk } };
        });
      }

      if (bid !== undefined) {
        for (const listener of listeners.current) listener({ symbol, timestamp, price: bid });
      }
    };

    const receiveSnapshot = (snapshot: MarketSnapshot) => {
      if (snapshot?.status === "available") receivePrice(snapshot);
    };

    socket.on("market:price", receivePrice);
    socket.on("market:snapshot", receiveSnapshot);
    socket.on("connect", subscribe);
    if (socket.connected) subscribe();

    return () => {
      socket.off("market:price", receivePrice);
      socket.off("market:snapshot", receiveSnapshot);
      socket.off("connect", subscribe);
      if (socket.connected) socket.emit("market:unsubscribe", { symbols: accountSymbols });
    };
  }, [accountId, symbols]);

  return { quotes, accountUpdate, subscribeToTicks, subscribeToTrades, isTradeSocketConnected };
}
