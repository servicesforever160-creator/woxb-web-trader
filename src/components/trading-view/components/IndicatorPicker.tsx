import { Check, Search, SquareFunction } from "lucide-react";
import { useState } from "react";
import { Button } from "@/src/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/src/components/ui/dialog";
import { Input } from "@/src/components/ui/input";
import { INDICATORS } from "../constants/indicators";
import type { IndicatorId } from "../constants/indicators";
import type { ChartSettings } from "../types/chart";

type IndicatorPickerProps = {
  settings: ChartSettings;
  onChange: (settings: ChartSettings) => void;
};

const indicatorIds = (Object.keys(INDICATORS) as IndicatorId[])
  .sort((first, second) => INDICATORS[first].label.localeCompare(INDICATORS[second].label));

export default function IndicatorPicker({ settings, onChange }: IndicatorPickerProps) {
  const [search, setSearch] = useState("");
  const query = search.trim().toLowerCase();
  const filtered = indicatorIds.filter((id) => INDICATORS[id].label.toLowerCase().includes(query));

  return (
    <Dialog onOpenChange={(open) => { if (!open) setSearch(""); }}>
      <DialogTrigger render={<Button variant="ghost" size="sm" className="chart-control-trigger" />}>
        <SquareFunction className="size-4" />
        Indicators
        {settings.indicators.length > 0 && <span>({settings.indicators.length})</span>}
      </DialogTrigger>
      <DialogContent className="max-h-[85dvh] grid-rows-[auto_auto_minmax(0,1fr)] sm:max-w-2xl">
        <DialogTitle className="pr-8">Add indicators</DialogTitle>
        <div className="relative">
          <Search className="pointer-events-none absolute top-2.5 left-3 size-4 text-muted-foreground" />
          <Input
            type="search"
            aria-label="Search indicators"
            placeholder="Search indicators"
            className="pl-9"
            value={search}
            onChange={(event) => setSearch(event.currentTarget.value)}
          />
        </div>

        <div className="chart-indicator-catalog">
          <div className="hidden items-center gap-2 self-start rounded-lg bg-muted px-3 py-2 font-medium sm:flex">
            <SquareFunction className="size-4" />
            Technical indicators
          </div>
          <ul aria-label="Technical indicators" className="min-h-0 overflow-y-auto overscroll-contain">
            {filtered.length === 0 && <li className="p-2 text-muted-foreground">No indicators found.</li>}
            {filtered.map((id) => {
              const applied = settings.indicators.includes(id);

              return (
                <li key={id}>
                  <Button
                    type="button"
                    variant="ghost"
                    className="h-auto min-h-8 w-full justify-between gap-2 py-1.5 text-left whitespace-normal"
                    disabled={applied}
                    onClick={() => onChange({ ...settings, indicators: [...settings.indicators, id] })}
                  >
                    {INDICATORS[id].label}
                    {applied && <Check className="size-4 shrink-0" aria-label="Applied" />}
                  </Button>
                </li>
              );
            })}
          </ul>
        </div>
      </DialogContent>
    </Dialog>
  );
}
