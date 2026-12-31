import { DaySparkline } from "./DaySparkline";
import { TableRow, TableCell } from "@/src/components/ui/table";
import { InstrumentIcon } from "../topbar/components/InstrumentIcon";
import { Button } from "@/src/components/ui/button";
import { ArrowDown, ArrowUp, GripVertical, Star } from "lucide-react";
import { useDrag, useDrop } from "react-dnd";
import { useCallback } from "react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/src/components/ui/tooltip";
import type { MarketQuote } from "@/src/types/market";
import type { MarketSymbol } from "./symbols.data";
import type { ColumnId } from "./QuoteTableHeader";
import { formatQuotePrice, type DayPreview, type SymbolPnl } from "./quotePreview";
import { pnlFormat } from "../utils/pnlFormat";

type SymbolRowProps = {
  columns: { id: ColumnId; label: string }[];
  profit?: SymbolPnl;
  preview?: DayPreview;
  symbol: MarketSymbol;
  quote?: MarketQuote;
  active: boolean;
  favorite: boolean;
  favoriteDisabled: boolean;
  onSelect: () => void;
  onToggleFavorite: () => void;
  rowId: string;
  rowIndex: number;
  onMove?: (from: string, to: string) => void;
  reorderDisabled: boolean;
};

const MARKET_SYMBOL_ROW = "market-symbol-row";
const spreadFormat = new Intl.NumberFormat("en-US", { maximumFractionDigits: 8 });
type DraggedRow = { id: string; index: number };

function DailyChange({ preview, bid }: { preview?: DayPreview; bid?: number }) {
  if (!preview) return <span title="Full day history unavailable">—</span>;
  const { open, closes } = preview;
  const latest = bid ?? closes[closes.length - 1];
  const change = (latest / open - 1) * 100;
  return (
    <div className="daily-change" data-trend={Math.sign(change)} title="Change since 00:00 UTC">
      {change > 0 ? <ArrowUp size={13} aria-label="Up" /> : change < 0 ? <ArrowDown size={13} aria-label="Down" /> : null}
      {Math.abs(change).toFixed(2)}%
      <DaySparkline preview={preview} latest={latest} />
    </div>
  );
}

export default function SymbolRow({
  symbol: { displaySymbol, symbol },
  columns,
  profit,
  preview,
  quote,
  active,
  favorite,
  favoriteDisabled,
  onSelect,
  onToggleFavorite,
  rowId,
  rowIndex,
  onMove,
  reorderDisabled,
}: SymbolRowProps) {
  const favoriteLabel = favorite ? "Remove from favorites" : "Add to favorites";
  const bid = quote?.bid?.price;
  const ask = quote?.ask?.price;
  const spread = bid !== undefined && ask !== undefined && Number.isFinite(bid) && Number.isFinite(ask)
    ? spreadFormat.format(ask - bid) : undefined;
  const direction = quote?.bid?.direction;
  const prices = { bid: formatQuotePrice(symbol, bid), ask: formatQuotePrice(symbol, ask) };
  const extended = (prices.bid.length > 11 || prices.ask.length > 11)
    && columns.some(column => column.id === "bid") && columns.some(column => column.id === "ask");
  const [{ isDragging }, drag, dragPreview] = useDrag(() => ({
    type: MARKET_SYMBOL_ROW,
    item: { id: rowId, index: rowIndex },
    canDrag: Boolean(onMove) && !reorderDisabled,
    collect: (monitor) => ({ isDragging: monitor.isDragging() }),
  }), [rowId, rowIndex, onMove, reorderDisabled]);
  const [{ dropPosition }, drop] = useDrop<DraggedRow, void, { dropPosition?: "before" | "after" }>(() => ({
    accept: MARKET_SYMBOL_ROW,
    canDrop: ({ id }) => Boolean(onMove) && !reorderDisabled && id !== rowId,
    drop: ({ id }) => onMove?.(id, rowId),
    collect: (monitor) => ({
      dropPosition: monitor.isOver() && monitor.canDrop()
        ? (monitor.getItem().index < rowIndex ? "after" : "before")
        : undefined,
    }),
  }), [rowId, rowIndex, onMove, reorderDisabled]);
  const connectRow = useCallback((element: HTMLTableRowElement | null) => {
    drop(element);
    dragPreview(element);
  }, [drop, dragPreview]);
  const connectGrip = useCallback((element: HTMLSpanElement | null) => {
    drag(element);
  }, [drag]);

  return (
    <TableRow
      ref={connectRow}
      className="symbol-row"
      title={spread === undefined ? displaySymbol : displaySymbol + " · Spread " + spread}
      data-active={active}
      data-extended={extended}
      data-dragging={isDragging}
      data-drop-position={dropPosition}
      onClick={onSelect}
    >
      <TableCell data-column="symbol">
        <div className="symbol-info flex items-center gap-1">
          {onMove && (
            <span
              ref={connectGrip}
              className="quote-row-grip"
              title={`Drag to reorder ${displaySymbol}`}
            >
              <GripVertical size={14} aria-hidden="true" />
            </span>
          )}
          <InstrumentIcon symbol={displaySymbol} tab />
          <Button
            variant="unstyled"
            type="button"
            className="min-w-0 truncate" title={displaySymbol}
            aria-pressed={active}
          >
            {displaySymbol}
          </Button>
          <Tooltip>
            <TooltipTrigger
              render={<Button variant="unstyled" />}
              type="button"
              className="quote-favorite"
              aria-label={`${favoriteLabel}: ${displaySymbol}`}
              aria-pressed={favorite}
              aria-disabled={favoriteDisabled}
              onClick={(event) => {
                event.stopPropagation();
                if (!favoriteDisabled) onToggleFavorite();
              }}
            >
              <Star size={13} fill={favorite ? "currentColor" : "none"} aria-hidden="true" />
            </TooltipTrigger>
            <TooltipContent>{favoriteLabel}</TooltipContent>
          </Tooltip>
        </div>
      </TableCell>
      {columns.slice(1).map(({ id, label }) => {
        if (id === "signal") return (
          <TableCell key={id} data-column={id} title="Latest bid movement">
            {direction ? <span className="quote-signal" data-price-direction={direction}>
              {direction === "up" ? <ArrowUp size={15} aria-label="Bid rose" /> : <ArrowDown size={15} aria-label="Bid fell" />}
            </span> : "—"}
          </TableCell>
        );
        if (id === "spread") return (
          <TableCell key={id} data-column={id} className="symbol-spread" title={spread}>
            <span className="quote-detail-label">{label}</span>
            {spread ?? "—"}
          </TableCell>
        );
        if (id === "change") return (
          <TableCell key={id} data-column={id} data-empty={!preview}>
            <span className="quote-detail-label">1D</span>
            <DailyChange preview={preview} bid={bid} />
          </TableCell>
        );
        if (id === "pnl") return (
          <TableCell key={id} data-column={id} className="symbol-pnl" data-trend={profit && Math.sign(profit.amount)}
            title={profit?.estimated ? "Estimated from the latest quote" : "Open P/L"}>
            <span className="quote-detail-label">{label}</span>
            {profit && Number.isFinite(profit.amount) ? pnlFormat.format(profit.amount) : "—"}
          </TableCell>
        );
        if (id === "symbol") return null;
        const price = prices[id];
        return (
          <TableCell key={id} data-column={id} className="symbol-price" data-label={label} title={price}>
            <span data-long={price.length > 10} data-price-direction={quote?.[id]?.direction}>{price}</span>
          </TableCell>
        );
      })}
    </TableRow>
  );
}
