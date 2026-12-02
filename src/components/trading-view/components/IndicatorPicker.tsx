import { SquareFunction } from "lucide-react";
import { useState } from "react";
import { Button } from "@/src/components/ui/button";
import { Input } from "@/src/components/ui/input";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/src/components/ui/popover";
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

  function toggleIndicator(id: IndicatorId) {
    const current = settings.indicators;
    const indicators = current.includes(id)
      ? current.filter((item) => item !== id)
      : [...current, id];

    onChange({ ...settings, indicators });
  }

  return (
    <Popover onOpenChange={(open) => { if (!open) setSearch(""); }}>
      <PopoverTrigger render={<Button variant="ghost" size="sm" className="chart-control-trigger" />}>
        <SquareFunction className="size-4" />
        Indicators
        {settings.indicators.length > 0 && <span>({settings.indicators.length})</span>}
      </PopoverTrigger>
      <PopoverContent align="start" className="w-80 max-w-[calc(100vw-2rem)]">
        <PopoverTitle>Indicators</PopoverTitle>
        <Input
          type="search"
          aria-label="Search indicators"
          placeholder="Search indicators"
          value={search}
          onChange={(event) => setSearch(event.currentTarget.value)}
        />
        <div className="max-h-72 overflow-y-auto overscroll-contain">
          {filtered.length === 0 && <p className="py-2 text-sm text-muted-foreground">No indicators found.</p>}
          {filtered.map((id) => {
            const { label, period } = INDICATORS[id];
            const enabled = settings.indicators.includes(id);
            const length = settings.indicatorPeriods?.[id] ?? period;

            return (
              <div key={id} className="flex items-center gap-2 py-1">
                <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-sm">
                  <input type="checkbox" checked={enabled} onChange={() => toggleIndicator(id)} />
                  {label}
                </label>
                {enabled && length !== undefined && (
                  <IndicatorLength
                    key={length}
                    label={label}
                    period={length}
                    onChange={(value) => onChange({
                      ...settings,
                      indicatorPeriods: { ...settings.indicatorPeriods, [id]: value },
                    })}
                  />
                )}
              </div>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}

function IndicatorLength({ label, period, onChange }: {
  label: string;
  period: number;
  onChange: (period: number) => void;
}) {
  return (
    <Input
      type="number"
      min={2}
      max={500}
      step={1}
      defaultValue={period}
      aria-label={`${label} length`}
      className="w-16 shrink-0"
      onBlur={(event) => {
        const { valueAsNumber } = event.currentTarget;
        if (Number.isInteger(valueAsNumber) && valueAsNumber >= 2 && valueAsNumber <= 500) {
          onChange(valueAsNumber);
        } else {
          event.currentTarget.value = String(period);
        }
      }}
      onKeyDown={(event) => { if (event.key === "Enter") event.currentTarget.blur(); }}
    />
  );
}
