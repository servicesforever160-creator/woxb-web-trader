import { Table, TableRow, TableHead, TableCell } from "@/src/components/ui/table";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/src/components/ui/input-group";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/src/components/ui/dialog";
import { ScrollArea } from "@/src/components/ui/scroll-area";
import { Check, Plus, Search } from "lucide-react";
import { Button as ClientButton } from "@/src/components/ui/client-button";
import { useMemo, useRef, useState } from "react";
import { InstrumentIcon } from "./InstrumentIcon";
import type { Instrument } from "../types/instrument";

type PairSearchModalProps = {
  onClose: () => void;
  onAdd: (instrument: Instrument) => void;
  addedSymbols: string[];
  instruments: Instrument[];
  disabled?: boolean;
};

export function PairSearchModal({
  onClose,
  onAdd,
  addedSymbols,
  instruments,
  disabled,
}: PairSearchModalProps) {
  const [query, setQuery] = useState("");

  const search = useRef<HTMLInputElement>(null);

  const filteredPairs = useMemo(() => {
    const term = query.trim().replaceAll("/", "").toLowerCase();
    return !term
      ? instruments
      : instruments.filter(({ symbol, displaySymbol, name }) =>
          `${displaySymbol ?? symbol} ${name}`.replaceAll("/", "").toLowerCase().includes(term),
        );
  }, [query, instruments]);

  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent
        className="flex max-h-[calc(100dvh-2rem)] flex-col gap-4 overflow-hidden p-0 pt-4 shadow-xl sm:max-w-[680px]"
        initialFocus={search}
      >
        <DialogHeader className="shrink-0 gap-1 px-4 sm:px-5">
          <p className="woxb-metric-label font-medium tracking-widest uppercase">Market watch</p>
          <DialogTitle className="woxb-panel-title text-base leading-6 font-semibold">
            Add currency pair
          </DialogTitle>
        </DialogHeader>
        <InputGroup className="mx-4 h-10 w-auto shrink-0 bg-background sm:mx-5">
          <InputGroupAddon className="pl-3">
            <Search aria-hidden />
          </InputGroupAddon>
          <InputGroupInput
            ref={search}
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search by pair or currency"
            aria-label="Search currency pairs"
            className="h-full min-w-0 pr-3 text-[13px] outline-none placeholder:text-muted-foreground"
          />
        </InputGroup>
        <ScrollArea className="instrument-results h-[440px] min-h-0 border-t">
          <Table className="instrument-table table-fixed tabular-nums">
            <thead className="sticky top-0 z-10 bg-muted">
              <TableRow>
                <TableHead>Pair</TableHead>
                <TableHead className="w-[21%]">Last price</TableHead>
                <TableHead className="w-[19%]">24h change</TableHead>
                <TableHead className="w-32">
                  <span className="sr-only">Add pair</span>
                </TableHead>
              </TableRow>
            </thead>
            <tbody>
              {filteredPairs.map((pair) => {
                const isAdded = addedSymbols.includes(pair.symbol);
                const label = pair.displaySymbol ?? pair.symbol;
                return (
                  <TableRow key={pair.symbol}>
                    <TableCell>
                      <div className="flex items-center gap-2.5">
                        <InstrumentIcon symbol={pair.symbol} />
                        <div className="min-w-0">
                          <div className="woxb-metric-value truncate text-foreground">{label}</div>
                          <div className="woxb-metric-label truncate" title={pair.name}>
                            {pair.name}
                          </div>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>{pair.price}</TableCell>
                    <TableCell
                      className={pair.change ? `pair-change ${pair.trend}` : "text-muted-foreground"}
                    >
                      {pair.change ? `${pair.trend === "up" ? "+" : "-"}${pair.change}` : "—"}
                    </TableCell>
                    <TableCell>
                      <ClientButton
                        type="button"
                        variant={isAdded ? "outline" : "default"}
                        className="w-22 px-2 align-middle"
                        aria-label={`${isAdded ? "Added" : "Add"} ${label}`}
                        disabled={isAdded || disabled}
                        onClick={() => onAdd(pair)}
                      >
                        <span className="flex items-center gap-1.5">
                          {isAdded ? (
                            <>
                              <Check /> Added
                            </>
                          ) : (
                            <>
                              <Plus /> Add
                            </>
                          )}
                        </span>
                      </ClientButton>
                    </TableCell>
                  </TableRow>
                );
              })}
            </tbody>
          </Table>
          {!filteredPairs.length && (
            <p
              role="status"
              className="px-5 py-8 text-center text-sm wrap-anywhere text-muted-foreground"
            >
              No currency pair matches “{query}”.
            </p>
          )}
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}
