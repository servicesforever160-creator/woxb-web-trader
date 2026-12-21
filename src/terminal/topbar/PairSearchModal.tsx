import { Table, TableRow, TableHead, TableCell } from "@/src/components/ui/table";
import { InputGroup, InputGroupInput } from "@/src/components/ui/input-group";
import { Dialog, DialogContent, DialogTitle } from "@/src/components/ui/dialog";
import { Check, Plus, Search, X } from "lucide-react";
import { Button } from "@/src/components/ui/button";
import { useMemo, useRef, useState } from "react";
import { InstrumentIcon } from "./InstrumentIcon";
import type { Instrument } from "./instruments.data";

type PairSearchModalProps = {
  onClose: () => void;
  onAdd: (instrument: Instrument) => void;
  addedSymbols: string[];
  instruments: Instrument[];
  disabled?: boolean;
};

export function PairSearchModal({ onClose, onAdd, addedSymbols, instruments, disabled }: PairSearchModalProps) {
  const [query, setQuery] = useState("");

  const search = useRef<HTMLInputElement>(null);

  const filteredPairs = useMemo(() => {
    const term = query.trim().replaceAll("/", "").toLowerCase();
    return !term ? instruments : instruments.filter(({ symbol, displaySymbol, name }) =>
      `${displaySymbol ?? symbol} ${name}`.replaceAll("/", "").toLowerCase().includes(term),
    );
  }, [query, instruments]);

  return (
    <Dialog open onOpenChange={open => { if (!open) onClose(); }}>
      <DialogContent className="instrument-modal flex flex-col gap-0 p-0 sm:max-w-[680px]"
        overlayClassName="instrument-modal-backdrop" initialFocus={search} showCloseButton={false}>
        <div className="instrument-modal-header">
          <div><p className="instrument-modal-eyebrow">Market watch</p><DialogTitle>Add currency pair</DialogTitle></div>
          <Button variant="ghost" size="icon" type="button" onClick={onClose} aria-label="Close modal"><X /></Button>
        </div>
        <InputGroup className="instrument-search h-auto w-auto">
          <Search size={16} aria-hidden />
          <InputGroupInput ref={search} type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search by pair or currency" aria-label="Search currency pairs" />
        </InputGroup>
        <div className="instrument-table-wrap">
          <Table className="instrument-table">
            <thead><TableRow><TableHead>Pair</TableHead><TableHead>Last price</TableHead><TableHead>24h change</TableHead><TableHead><span className="sr-only">Add pair</span></TableHead></TableRow></thead>
            <tbody>
              {filteredPairs.map((pair) => {
                const isAdded = addedSymbols.includes(pair.symbol);
                return <TableRow key={pair.symbol}>
                  <TableCell><div className="pair-name"><InstrumentIcon symbol={pair.symbol} /><span><strong>{pair.displaySymbol ?? pair.symbol}</strong><small>{pair.name}</small></span></div></TableCell>
                  <TableCell>{pair.price}</TableCell>
                  <TableCell className={`pair-change ${pair.trend}`}>{pair.change ? `${pair.trend === "up" ? "+" : "-"}${pair.change}` : "—"}</TableCell>
                  <TableCell>
                    <Button variant={isAdded ? "outline" : "default"} size="sm" type="button" className="min-w-20"
                      disabled={isAdded || disabled} onClick={() => onAdd(pair)}>
                      {isAdded ? <><Check /> Added</> : <><Plus /> Add</>}
                    </Button>
                  </TableCell>
                </TableRow>;
              })}
            </tbody>
          </Table>
          {!filteredPairs.length && <p className="instrument-empty-state">No currency pair matches “{query}”.</p>}
        </div>
      </DialogContent>
    </Dialog>
  );
}
