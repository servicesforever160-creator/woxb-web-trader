import { InstrumentIcon } from "../topbar/InstrumentIcon";
import { Button } from "@/src/components/ui/button";
import { ArrowDown, ArrowUp, GripVertical, Star } from "lucide-react";
import { useDrag, useDrop } from "react-dnd";
import { useCallback } from "react";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/src/components/ui/tooltip";
import type { MarketQuote } from "@/src/types/market";
import type { MarketSymbol } from "./symbols.data";
import type { ColumnId } from "./QuoteTableHeader";
import type { DayPreview, SymbolPnl } from "./quotePreview";

type SymbolRowProps = {
  columns: { id: ColumnId }[];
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
  onMove: (from: string, to: string) => void;
};

const MARKET_SYMBOL_ROW = "market-symbol-row";
type DraggedRow = { id: string; index: number };

const pnlFormat = new Intl.NumberFormat("en-US", {
  signDisplay: "exceptZero", minimumFractionDigits: 2, maximumFractionDigits: 3,
});

function DailyChange({ preview, bid }: { preview?: DayPreview; bid?: number }) {
  if (!preview) return <span title="Full day history unavailable">—</span>;
  const { open, closes } = preview;
  const latest = bid ?? closes[closes.length - 1];
  const change = (latest / open - 1) * 100;
  const points = [open, ...closes, latest];
  const low = Math.min(...points);
  const range = Math.max(...points) - low;
  const y = (price: number) => range ? 17 - (price - low) / range * 14 : 10;
  const path = points.map((price, i) => `${i * 48 / (points.length - 1)},${y(price)}`).join(" ");
  return (
    <div className="daily-change" data-trend={Math.sign(change)} title="Change since 00:00 UTC">
      {change > 0 ? <ArrowUp size={13} aria-label="Up" /> : change < 0 ? <ArrowDown size={13} aria-label="Down" /> : null}
      {Math.abs(change).toFixed(2)}%
      <svg width="48" height="20" viewBox="0 0 48 20" aria-hidden>
        <path d={`M0 ${y(open)}h48`} stroke="currentColor" strokeDasharray="1 2" opacity=".6" />
        <polygon points={`0,20 ${path} 48,20`} fill="currentColor" opacity=".14" />
        <polyline points={path} fill="none" stroke="currentColor" strokeWidth=".9" />
      </svg>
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
}: SymbolRowProps) {
  const favoriteLabel = favorite ? "Remove from favorites" : "Add to favorites";
  const bid = quote?.bid?.price;
  const ask = quote?.ask?.price;
  const spread = bid !== undefined && ask !== undefined ? ask - bid : undefined;
  const direction = quote?.bid?.direction;
  const format = (price?: number) => price?.toLocaleString("en-US", {
    minimumFractionDigits: symbol.startsWith("XAU/") || symbol.endsWith("/JPY") ? 3 : 2,
    maximumFractionDigits: 8,
  }) ?? "—";
  const [{ isDragging }, drag, dragPreview] = useDrag(() => ({
    type: MARKET_SYMBOL_ROW,
    item: { id: rowId, index: rowIndex },
    collect: (monitor) => ({ isDragging: monitor.isDragging() }),
  }), [rowId, rowIndex]);
  const [{ dropPosition }, drop] = useDrop<DraggedRow, void, { dropPosition?: "before" | "after" }>(() => ({
    accept: MARKET_SYMBOL_ROW,
    canDrop: ({ id }) => id !== rowId,
    drop: ({ id }) => onMove(id, rowId),
    collect: (monitor) => ({
      dropPosition: monitor.isOver() && monitor.canDrop()
        ? (monitor.getItem().index < rowIndex ? "after" : "before")
        : undefined,
    }),
  }), [rowId, rowIndex, onMove]);
  const connectRow = useCallback((element: HTMLTableRowElement | null) => {
    drop(element);
    dragPreview(element);
  }, [drop, dragPreview]);
  const connectGrip = useCallback((element: HTMLSpanElement | null) => {
    drag(element);
  }, [drag]);

  return (
    <tr
      ref={connectRow}
      className="symbol-row"
      title={spread === undefined ? displaySymbol : displaySymbol + " · Spread " + spread.toLocaleString("en-US", { maximumFractionDigits: 8 })}
      data-active={active}
      data-dragging={isDragging}
      data-drop-position={dropPosition}
      onClick={onSelect}
    >
      <td>
        <div className="symbol-info flex items-center gap-1">
          <span
            ref={connectGrip}
            className="quote-row-grip"
            title={`Drag to reorder ${displaySymbol}`}
          >
            <GripVertical size={14} aria-hidden="true" />
          </span>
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
      </td>
      {columns.slice(1).map(({ id }) => {
        if (id === "signal") return (
          <td key={id} title="Latest bid movement">
            {direction ? <span className="quote-signal" data-price-direction={direction}>
              {direction === "up" ? <ArrowUp size={15} aria-label="Bid rose" /> : <ArrowDown size={15} aria-label="Bid fell" />}
            </span> : "—"}
          </td>
        );
        if (id === "change") return <td key={id}><DailyChange preview={preview} bid={bid} /></td>;
        if (id === "pnl") return (
          <td key={id} className="symbol-pnl" data-trend={profit && Math.sign(profit.amount)}
            title={profit?.estimated ? "Estimated from the latest quote" : "Open P/L"}>
            {profit && Number.isFinite(profit.amount) ? pnlFormat.format(profit.amount) : "—"}
          </td>
        );
        if (id === "symbol") return null;
        const price = format(quote?.[id]?.price);
        return (
          <td key={id} className="symbol-price" title={price}>
            <span data-long={price.length > 10} data-price-direction={quote?.[id]?.direction}>{price}</span>
          </td>
        );
      })}
    </tr>
  );
}
