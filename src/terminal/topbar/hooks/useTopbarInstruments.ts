import { useInitialData } from "@/src/terminal/initialData";
import { useEffect, useMemo, useRef, useState } from "react";
import { useChartPreference } from "@/src/components/trading-view/useChartStorage";
import { addShortcutSymbols } from "@/src/services/api/shortcut-symbols/add-shortcut-symbols.api";
import { getShortcutSymbols } from "@/src/services/api/shortcut-symbols/get-shortcut-symbols.api";
import { removeShortcutSymbols } from "@/src/services/api/shortcut-symbols/remove-shortcut-symbols.api";
import type { MarketQuotes } from "@/src/types/market";
import { DEFAULT_TOPBAR_SYMBOLS, INSTRUMENTS } from "../constants/instruments.data";
import type { Instrument } from "../types/instrument";
import { formatQuotePrice } from "../../market-watch/quotePreview";
import { chartSymbolCookie, getBaseSymbol, getQuoteSymbol, resolveActiveSymbol } from "../../market-watch/symbols.data";
import type { MarketSymbol } from "../../market-watch/symbols.data";

const getInstrument = (symbol: string) => INSTRUMENTS.find((instrument) => instrument.symbol === symbol);

export function useTopbarInstruments(
  marketSymbols: MarketSymbol[],
  quotes: MarketQuotes,
  accountId?: string,
) {
  const initialShortcuts = useInitialData("shortcuts");
  const [isInstrumentModalOpen, setIsInstrumentModalOpen] = useState(false);
  const [selectedSymbol, selectSymbol] = useChartPreference(
    `woxb.chart.symbol:${accountId ?? ""}`,
    DEFAULT_TOPBAR_SYMBOLS[0],
  );
  const [shortcuts, setShortcuts] = useState<string[]>();
  const [shortcutsError, setShortcutsError] = useState("");
  const [savingShortcuts, setSavingShortcuts] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const requestRef = useRef<AbortController | null>(null);
  const savingRef = useRef(false);

  useEffect(() => {
    if (!accountId) return;

    const controller = new AbortController();
    requestRef.current = controller;
    const { signal } = controller;

    void (initialShortcuts() ?? getShortcutSymbols(signal)).then((result) => {
      if (signal.aborted) return;
      if (result.success) setShortcuts(result.data);
      else setShortcutsError(result.message);
    });

    return () => controller.abort();
  }, [accountId, loadAttempt, initialShortcuts]);

  const availableInstruments = useMemo(() => {
    const available = new Map<string, Instrument>();
    for (const { symbol, displaySymbol } of marketSymbols) {
      const bid = quotes[symbol]?.bid;
      const instrument = getInstrument(symbol);
      available.set(symbol, {
        symbol,
        displaySymbol,
        name: instrument?.name ?? symbol,
        icon: instrument?.icon ?? "coin",
        price: formatQuotePrice(symbol, bid?.price),
        priceDirection: bid?.direction,
        change: "",
        trend: "up",
      });
    }
    return available;
  }, [marketSymbols, quotes]);

  const instruments = (shortcuts ?? []).flatMap((symbol) => {
    const instrument = availableInstruments.get(getQuoteSymbol(symbol));
    return instrument ? [instrument] : [];
  });
  const addedSymbols = instruments.map((instrument) => instrument.symbol);
  const activeSymbol = resolveActiveSymbol(addedSymbols, selectedSymbol);

  useEffect(() => {
    if (!accountId || !activeSymbol) return;
    document.cookie = chartSymbolCookie(accountId) + "=" + encodeURIComponent(activeSymbol) + "; Path=/; SameSite=Lax";
  }, [accountId, activeSymbol]);

  const activeInstrument = availableInstruments.get(activeSymbol);
  const pair = activeInstrument?.displaySymbol || activeSymbol;
  const price = activeInstrument?.price;
  const tabLabel = price && price !== "—" ? `${pair} ${price}` : pair;
  const baseTitle = useRef("");

  useEffect(() => {
    const original = document.title;
    baseTitle.current = original;
    return () => {
      if (document.title.endsWith(` | ${original}`)) document.title = original;
    };
  }, []);

  useEffect(() => {
    document.title = tabLabel ? `${tabLabel} | ${baseTitle.current}` : baseTitle.current;
  }, [tabLabel]);

  const retryShortcuts = () => {
    setShortcutsError("");
    setLoadAttempt((current) => current + 1);
  };

  async function updateShortcuts(symbol: string, write: typeof addShortcutSymbols) {
    const signal = requestRef.current?.signal;
    if (!shortcuts || savingRef.current || !signal || signal.aborted) return false;

    savingRef.current = true;
    setSavingShortcuts(true);

    try {
      const result = await write([getBaseSymbol(symbol)], signal);
      if (signal.aborted || !result.success) return false;

      setShortcuts(result.data);
      return true;
    } finally {
      savingRef.current = false;
      if (!signal.aborted) setSavingShortcuts(false);
    }
  }

  async function setActiveSymbol(symbol: string) {
    if (!availableInstruments.has(symbol)) return false;
    if (!addedSymbols.includes(symbol) && !(await updateShortcuts(symbol, addShortcutSymbols)))
      return false;

    selectSymbol(symbol);
    return true;
  }

  function closeInstrument(symbol: string) {
    if (addedSymbols.includes(symbol)) void updateShortcuts(symbol, removeShortcutSymbols);
  }

  return {
    instruments,
    isInstrumentModalOpen,
    setIsInstrumentModalOpen,
    availableInstruments: [...availableInstruments.values()],
    activeSymbol,
    setActiveSymbol,
    closeInstrument,
    addedSymbols,
    shortcutsLoading: Boolean(accountId && !shortcuts && !shortcutsError),
    shortcutsError,
    retryShortcuts,
    canEditShortcuts: Boolean(shortcuts && !savingShortcuts),
    savingShortcuts,
  };
}
