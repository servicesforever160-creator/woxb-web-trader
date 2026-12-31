import { TableRow, TableHead } from "@/src/components/ui/table";
import { SelectionCheckbox } from "@/src/components/ui/data-table/selection-checkbox";
import { Label } from "@/src/components/ui/label";
import { Button } from "@/src/components/ui/button";
import { useRef, useState, type PointerEvent } from "react";
import { ArrowUpDown, EllipsisVertical } from "lucide-react";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/src/components/ui/popover";
import { useChartPreference } from "@/src/components/trading-view/useChartStorage";

const columns = [
  { id: "symbol", label: "Symbol", width: 162, min: 112 },
  { id: "signal", label: "Signal", width: 48, min: 42 },
  { id: "bid", label: "Bid", width: 98, min: 70 },
  { id: "ask", label: "Ask", width: 98, min: 70 },
  { id: "spread", label: "Spread", width: 82, min: 64 },
  { id: "change", label: "1D change", width: 112, min: 90 },
  { id: "pnl", label: "P/L", width: 90, min: 74 },
] as const;

export type ColumnId = typeof columns[number]["id"];

export function useQuoteColumns(currency?: string) {
  const [hidden, setHidden] = useChartPreference("woxb.instruments.hidden", "");
  const [widths, setWidths] = useState<Partial<Record<ColumnId, number>>>({});
  const excluded = new Set(hidden.split(",").filter(Boolean));
  const options = columns.map(column => ({
    ...column,
    label: column.id === "pnl" && currency ? "P/L, " + currency : column.label,
    width: widths[column.id] ?? column.width,
    resized: widths[column.id] !== undefined,
    visible: column.id === "symbol" || !excluded.has(column.id),
  }));
  const visible = options.filter(column => column.visible);
  return {
    options, visible,
    toggle(id: ColumnId) {
      if (excluded.has(id)) excluded.delete(id);
      else excluded.add(id);
      setHidden([...excluded].join(","));
    },
    resize(id: ColumnId, width: number) {
      setWidths(current => ({ ...current, [id]: width }));
    },
    reset() {
      setHidden("");
      setWidths({});
    },
  };
}

type Columns = ReturnType<typeof useQuoteColumns>;

export function InstrumentOptions({ columns }: { columns: Columns }) {
  return (
    <Popover>
      <PopoverTrigger className="icon-button" aria-label="Instrument options" title="Instrument options">
        <EllipsisVertical size={16} />
      </PopoverTrigger>
      <PopoverContent align="end" className="instrument-options w-48">
        <PopoverTitle>Columns</PopoverTitle>
        {columns.options.slice(1).map(column => (
          <Label inline key={column.id}>
            <SelectionCheckbox checked={column.visible} onCheckedChange={() => columns.toggle(column.id)} />
            {column.label}
          </Label>
        ))}
        <Button variant="ghost" size="sm" className="reset-columns" type="button" onClick={columns.reset}>Reset columns</Button>
      </PopoverContent>
    </Popover>
  );
}

export default function QuoteTableHeader({ columns }: { columns: Columns }) {
  const drag = useRef<{ x: number; width: number } | null>(null);
  function startResize(event: PointerEvent<HTMLSpanElement>) {
    const cell = event.currentTarget.closest("th");
    if (event.button !== 0 || !cell) return;
    drag.current = { x: event.clientX, width: cell.offsetWidth };
    event.currentTarget.setPointerCapture(event.pointerId);
    event.preventDefault();
  }

  return (
    <thead>
      <TableRow>
        {columns.visible.map(({ id, label, width, min }) => (
          <TableHead key={id} data-column={id}
            title={id === "signal" ? "Latest bid movement" : id === "spread" ? "Ask − Bid"
              : id === "change" ? "Change since 00:00 UTC" : undefined}>
            {id === "signal" ? (
              <><span className="signal-label">{label}</span><ArrowUpDown className="signal-icon" aria-label={label} size={14} /></>
            ) : label}
            <span
              className="quote-column-resizer"
              role="separator"
              tabIndex={0}
              aria-label={`Resize ${label} column`}
              aria-orientation="vertical"
              aria-valuemin={min}
              aria-valuenow={width}
              onPointerDown={startResize}
              onPointerMove={event => {
                if (drag.current) columns.resize(id, Math.max(min, drag.current.width + event.clientX - drag.current.x));
              }}
              onLostPointerCapture={() => { drag.current = null; }}
              onKeyDown={event => {
                if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
                event.preventDefault();
                columns.resize(id, Math.max(min, width + (event.key === "ArrowLeft" ? -8 : 8)));
              }}
            />
          </TableHead>
        ))}
      </TableRow>
    </thead>
  );
}
