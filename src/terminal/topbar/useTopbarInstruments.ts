import { useMemo, useState } from "react";
import { useChartPreference } from "@/src/components/trading-view/useChartStorage";
import type { MarketQuotes } from "@/src/types/market";
import { DEFAULT_TOPBAR_SYMBOLS, INSTRUMENTS } from "./instruments.data";
import type { Instrument } from "./instruments.data";
import { formatQuotePrice } from "../market-watch/quotePreview";
import type { MarketSymbol } from "../market-watch/symbols.data";

const getInstrument = (symbol: string) => INSTRUMENTS.find((instrument) => instrument.symbol === symbol);

export function useTopbarInstruments(
  marketSymbols: MarketSymbol[],
  quotes: MarketQuotes,
  accountId?: string,
) {
  const [isInstrumentModalOpen, setIsInstrumentModalOpen] = useState(false);
  const [selectedSymbol, selectSymbol] = useChartPreference(`woxb.chart.symbol:${accountId ?? ""}`, DEFAULT_TOPBAR_SYMBOLS[0]);
  const [savedTabs, saveTabs] = useChartPreference(
    `woxb.chart.tabs:${accountId ?? ""}`,
    JSON.stringify([...new Set([...DEFAULT_TOPBAR_SYMBOLS, selectedSymbol])]),
  );
  const symbols = useMemo(() => {
    try {
      const list: unknown = JSON.parse(savedTabs);
      return Array.isArray(list) && list.every(item => typeof item === "string") ? list : DEFAULT_TOPBAR_SYMBOLS;
    } catch {
      return DEFAULT_TOPBAR_SYMBOLS;
    }
  }, [savedTabs]);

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

  const instruments = symbols.flatMap((symbol) => {
    const instrument = availableInstruments.get(symbol);
    return instrument ? [instrument] : [];
  });
  // An empty saved list means the user explicitly closed the last chart.
  if (symbols.length && !instruments.length) {
    const first = availableInstruments.values().next().value;
    if (first) instruments.push(first);
  }
  const addedSymbols = instruments.map(instrument => instrument.symbol);
  const activeSymbol = addedSymbols.includes(selectedSymbol)
    ? selectedSymbol
    : addedSymbols[0] ?? "";

  const setActiveSymbol = (symbol: string) => {
    if (!addedSymbols.includes(symbol)) saveTabs(JSON.stringify([...addedSymbols, symbol]));
    selectSymbol(symbol);
  };

  const closeInstrument = (symbol: string) => {
    const index = addedSymbols.indexOf(symbol);
    if (index < 0) return;
    const remaining = addedSymbols.filter(item => item !== symbol);
    saveTabs(JSON.stringify(remaining));
    if (symbol === activeSymbol) selectSymbol(remaining[index] ?? remaining[index - 1] ?? "");
  };

  return {
    instruments,
    isInstrumentModalOpen,
    setIsInstrumentModalOpen,
    availableInstruments: [...availableInstruments.values()],
    activeSymbol,
    setActiveSymbol,
    closeInstrument,
    addedSymbols,
  };
}
