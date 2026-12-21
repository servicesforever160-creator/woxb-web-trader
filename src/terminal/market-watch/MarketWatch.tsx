import { Table, TableRow, TableCell } from "@/src/components/ui/table";
import { InputGroup } from "@/src/components/ui/input-group";
import { Button } from "@/src/components/ui/button";
import "./MarketWatch.css";
import { useCallback, useMemo, useState } from "react";
import { DndProvider } from "react-dnd";
import { HTML5Backend } from "react-dnd-html5-backend";
import Skeleton from "@/src/components/ui/skeleton";
import { TooltipProvider } from "@/src/components/ui/tooltip";
import type { MarketQuotes } from "@/src/types/market";
import type { useMarketSymbols } from "../hooks/useMarketSymbols";
import { Search, X } from "lucide-react";
import type { Trade } from "@/src/services/api/trade/trade.types";
import { symbolProfits, type DayPreview } from "./quotePreview";
import SearchBox from "./SearchBox";
import MarketTabs from "./MarketTabs";
import { instrumentGroup, type MarketCategory } from "./marketCategories";
import { getBaseSymbol } from "./symbols.data";
import SymbolRow from "./SymbolRow";
import QuoteTableHeader, { InstrumentOptions, useQuoteColumns } from "./QuoteTableHeader";

type MarketWatchProps = {
  market: ReturnType<typeof useMarketSymbols>;
  quotes: MarketQuotes;
  currency?: string;
  positions: ReadonlyMap<string, Trade>;
  closed: ReadonlyMap<string, Trade>;
  previews: Record<string, DayPreview>;
  activeSymbol: string;
  category: MarketCategory;
  setCategory: (value: MarketCategory) => void;
  onCollapse: () => void;
  onSelect: (symbol: string) => void;
};

export default function MarketWatch({
  market, quotes, currency, positions, closed, previews, activeSymbol, onSelect, onCollapse, category, setCategory,
}: MarketWatchProps) {
  const [search, setSearch] = useState("");
  const columns = useQuoteColumns(currency);
  const profits = useMemo(() => symbolProfits(positions, quotes, currency), [positions, quotes, currency]);
  const today = new Date().toISOString().slice(0, 10);
  const {
    symbols, favorites, loading, marketError, favoritesError, pendingFavorite, retry, toggleFavorite,
    orderOverrides, saveOrder, savingOrder,
  } = market;

  const query = search.trim().replaceAll("/", "").toUpperCase();
  const rows = useMemo(() => symbols.map((symbol) => ({
    id: `${symbol.category}:${symbol.accountSymbol}`,
    group: instrumentGroup(symbol),
    symbol,
    order: orderOverrides.get(symbol.symbolId) ?? symbol.order,
  })), [symbols, orderOverrides]);
  const orderedRows = useMemo(() => [...rows].sort((first, second) =>
    (first.order ?? Number.MAX_SAFE_INTEGER) - (second.order ?? Number.MAX_SAFE_INTEGER),
  ), [rows]);

  const ranked = category === "Most traded" || category === "Top movers";
  const localRanking = ranked && !rows.some(row => row.group === category);
  const scores = useMemo(() => {
    const scores = new Map<string, number>();
    if (!localRanking) return scores;
    if (category === "Most traded") {
      for (const trade of [...positions.values(), ...closed.values()]) {
        const base = getBaseSymbol(trade.symbol);
        scores.set(base, (scores.get(base) ?? 0) + 1);
      }
    } else {
      for (const [symbol, preview] of Object.entries(previews)) {
        if (preview.day !== today) continue;
        const price = quotes[symbol]?.bid?.price ?? preview.closes.at(-1);
        if (price !== undefined) scores.set(getBaseSymbol(symbol), Math.abs(price / preview.open - 1));
      }
    }
    return scores;
  }, [localRanking, category, positions, closed, previews, quotes, today]);
  const seen = new Set<string>();
  const visibleRows = orderedRows.filter(({ group, symbol: { baseSymbol, accountSymbol } }) => {
    if (seen.has(accountSymbol) || !accountSymbol.replaceAll("/", "").toUpperCase().includes(query)) return false;
    const matches = category === "All" || (category === "Favorites" ? favorites?.has(baseSymbol)
      : localRanking ? scores.has(baseSymbol) : group === category);
    if (matches) seen.add(accountSymbol);
    return matches;
  });
  if (localRanking) visibleRows.sort((a, b) =>
    (scores.get(b.symbol.baseSymbol) ?? 0) - (scores.get(a.symbol.baseSymbol) ?? 0));
  const error = marketError || (category === "Favorites" ? favoritesError : "");

  const moveRow = useCallback((from: string, to: string) => {
    if (savingOrder || localRanking) return;

    const order = [...orderedRows];
    const source = order.findIndex(({ id }) => id === from);
    const destination = order.findIndex(({ id }) => id === to);
    if (source === -1 || destination === -1 || source === destination) return;

    const [moved] = order.splice(source, 1);
    order.splice(destination, 0, moved);

    // Saved positions sort before unset positions. Keep the unordered tail untouched.
    const lastSaved = order.findLastIndex((row) => row.order != null);
    const updates = order.slice(0, Math.max(destination, lastSaved) + 1).flatMap((row, position) =>
      row.order === position ? [] : [{ symbol_id: row.symbol.symbolId, order: position }],
    );
    void saveOrder(updates);
  }, [localRanking, orderedRows, saveOrder, savingOrder]);

  return (
    <div className="market-watch-panel">
      <div className="market-watch-header">
        <h2 className="woxb-panel-title mr-auto">Instruments</h2>
        <InstrumentOptions columns={columns} />
        <Button variant="ghost" size="icon-sm" className="icon-button" type="button" aria-label="Collapse instruments" title="Close instruments" onClick={onCollapse}><X size={16} /></Button>
      </div>

      <div className="market-filters">
        <InputGroup className="search-wrapper">
          <Search size={16} aria-hidden="true" />
          <SearchBox value={search} onChange={setSearch} />
        </InputGroup>
        <MarketTabs value={category} onChange={setCategory} />
      </div>
      {localRanking && !loading && !marketError && (
        <p className="market-ranking-source">
          {category === "Most traded" ? "Your open trades and trades closed this session" : "By absolute 1D change for loaded charts"}
        </p>
      )}

      <div className="symbol-list" aria-busy={loading} key={category}>
        <DndProvider backend={HTML5Backend}>
          <TooltipProvider delay={250}>
            <Table className="quote-table" aria-label="Market Watch quotes">
              <colgroup>
                {columns.visible.map(({ id, width, resized }) => (
                  <col key={id} data-column={id} data-resized={resized} style={{ width }} />
                ))}
              </colgroup>
              <QuoteTableHeader columns={columns} />
              <tbody>
                {loading ? (
                  Array.from({ length: 5 }, (_, index) => (
                    <TableRow className="symbol-row" key={index}>
                      {columns.visible.map(({ id }) => (
                        <TableCell key={id} data-column={id}><Skeleton className="h-4 w-4/5" /></TableCell>
                      ))}
                    </TableRow>
                  ))
                ) : error || !visibleRows.length ? (
                  <TableRow>
                    <TableCell colSpan={columns.visible.length} className="market-empty-state">
                      <div className="market-empty-content">
                        {error ? (
                          <div role="status">
                            <p>{error}</p>
                            <Button variant="unstyled" type="button" className="mt-2 underline" onClick={retry}>Retry</Button>
                          </div>
                        ) : category === "Favorites" && !query ? "No favorite symbols yet." : "No symbols found."}
                      </div>
                    </TableCell>
                  </TableRow>
                ) : visibleRows.map(({ id, symbol }, index) => (
                  <SymbolRow
                    key={id}
                    rowId={id}
                    rowIndex={index}
                    symbol={symbol}
                    quote={quotes[symbol.symbol]}
                    columns={columns.visible}
                    preview={previews[symbol.symbol]?.day === today ? previews[symbol.symbol] : undefined}
                    profit={profits.get(symbol.symbol)}
                    active={activeSymbol === symbol.symbol}
                    favorite={favorites?.has(symbol.baseSymbol) ?? false}
                    favoriteDisabled={!favorites || pendingFavorite !== undefined}
                    onSelect={() => onSelect(symbol.symbol)}
                    onToggleFavorite={() => void toggleFavorite(symbol)}
                    onMove={localRanking ? undefined : moveRow}
                    reorderDisabled={savingOrder}
                  />
                ))}
              </tbody>
            </Table>
          </TooltipProvider>
        </DndProvider>
      </div>
    </div>
  );
}
