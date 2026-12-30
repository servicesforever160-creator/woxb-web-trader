import { InitialDataContext } from "@/src/terminal/initialData";
import { useCallback, useContext, useEffect, useRef, useState } from "react";
import { getMarketSymbols } from "@/src/services/api/market/get-market-symbols.api";
import { getFavoriteSymbols } from "@/src/services/api/market/get-favorite-symbols.api";
import { addFavoriteSymbols } from "@/src/services/api/market/add-favorite-symbols.api";
import { removeFavoriteSymbols } from "@/src/services/api/market/remove-favorite-symbols.api";
import { updateMarketSymbolOrder, type MarketSymbolOrder } from "@/src/services/api/market/update-market-symbol-order.api";
import { getBaseSymbol, toMarketSymbols } from "../market-watch/symbols.data";
import type { MarketSymbol } from "../market-watch/symbols.data";

const EMPTY_MARKET: MarketSymbol[] = [];
const ORDER_BATCH_SIZE = 100;

export function useMarketSymbols() {
  const session = useContext(InitialDataContext);
  const [initial] = useState(() => ({
    market: session?.used.has("market") ? undefined : session?.data?.market,
    favorites: session?.used.has("favorites") ? undefined : session?.data?.favorites,
  }));
  const [symbols, setSymbols] = useState(() => initial.market ? toMarketSymbols(initial.market) : EMPTY_MARKET);
  const [favorites, setFavorites] = useState(() =>
    initial.favorites ? new Set(initial.favorites.map(getBaseSymbol)) : undefined,
  );
  const [marketError, setMarketError] = useState("");
  const [favoritesError, setFavoritesError] = useState("");
  const [loading, setLoading] = useState(!initial.market || !initial.favorites);
  const [pendingFavorite, setPendingFavorite] = useState<string>();
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [orderOverrides, setOrderOverrides] = useState<ReadonlyMap<string, number>>(() => new Map());
  const [savingOrder, setSavingOrder] = useState(false);
  const requestRef = useRef<AbortController | null>(null);
  const savingRef = useRef(false);
  const savingOrderRef = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    requestRef.current = controller;
    const { signal } = controller;

    const hasMarket = loadAttempt === 0 && !!initial.market;
    const hasFavorites = loadAttempt === 0 && !!initial.favorites;
    if (hasMarket) session?.used.add("market");
    if (hasFavorites) session?.used.add("favorites");
    if (hasMarket && hasFavorites) return () => controller.abort();

    const market = hasMarket ? undefined : getMarketSymbols(signal).then((response) => {
      if (signal.aborted) return;
      if (response.success) {
        const nextSymbols = toMarketSymbols(response.data);
        setSymbols((current) => {
          const unchanged = current.length === nextSymbols.length && current.every((symbol, index) =>
            symbol.accountSymbol === nextSymbols[index].accountSymbol
            && symbol.symbolId === nextSymbols[index].symbolId
            && symbol.category === nextSymbols[index].category
            && symbol.contractSize === nextSymbols[index].contractSize
            && symbol.order === nextSymbols[index].order,
          );
          return unchanged ? current : nextSymbols;
        });
        setOrderOverrides(new Map());
        setMarketError("");
      } else {
        setMarketError(response.message);
      }
    });

    const saved = hasFavorites ? undefined : getFavoriteSymbols(signal).then((response) => {
      if (signal.aborted) return;
      if (response.success) {
        setFavorites(new Set(response.data.map(getBaseSymbol)));
        setFavoritesError("");
      } else {
        setFavoritesError(response.message);
      }
    });

    void Promise.all([market, saved]).then(() => {
      if (!signal.aborted) setLoading(false);
    });

    return () => controller.abort();
  }, [loadAttempt, initial, session]);

  const retry = () => {
    if (savingRef.current || savingOrderRef.current) return;
    setLoading(true);
    setLoadAttempt((current) => current + 1);
  };

  const toggleFavorite = async ({ accountSymbol, baseSymbol }: MarketSymbol) => {
    const signal = requestRef.current?.signal;
    if (loading || !favorites || savingRef.current || !signal || signal.aborted) return;

    savingRef.current = true;
    setPendingFavorite(baseSymbol);

    try {
      const write = favorites.has(baseSymbol) ? removeFavoriteSymbols : addFavoriteSymbols;
      const response = await write([accountSymbol], signal);
      if (!signal.aborted && response.success) {
        setFavorites(new Set(response.data.map(getBaseSymbol)));
      }
    } finally {
      savingRef.current = false;
      if (!signal.aborted) setPendingFavorite(undefined);
    }
  };

  const saveOrder = useCallback(async (updates: MarketSymbolOrder[]) => {
    const signal = requestRef.current?.signal;
    if (loading || savingOrderRef.current || !updates.length || !signal || signal.aborted) return;

    const confirmed = new Map(orderOverrides);
    const optimistic = new Map(confirmed);
    for (const { symbol_id, order } of updates) optimistic.set(symbol_id, order);

    savingOrderRef.current = true;
    setSavingOrder(true);
    setOrderOverrides(optimistic);

    try {
      for (let offset = 0; offset < updates.length; offset += ORDER_BATCH_SIZE) {
        const symbols = updates.slice(offset, offset + ORDER_BATCH_SIZE);
        const result = await updateMarketSymbolOrder({ symbols }, signal);
        if (signal.aborted || !result.success) break;

        for (const { symbol_id, order } of result.data) confirmed.set(symbol_id, order);
      }
    } finally {
      savingOrderRef.current = false;
      if (!signal.aborted) {
        setOrderOverrides(confirmed);
        setSavingOrder(false);
      }
    }
  }, [loading, orderOverrides]);

  return {
    symbols, favorites, marketError, favoritesError, loading, pendingFavorite, retry, toggleFavorite,
    orderOverrides, saveOrder, savingOrder,
  };
}
