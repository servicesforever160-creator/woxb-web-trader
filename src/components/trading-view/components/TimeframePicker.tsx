import { ChevronUp, Plus } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "@/src/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/src/components/ui/popover";
import { TIMEFRAMES } from "../constants/chart";
import type { Timeframe } from "../types/chart";
import "./TimeframePicker.css";

// Only options mapped to an existing market history interval are selectable.
const groups: { name: string; options: [label: string, value?: Timeframe][] }[] = [
  { name: "Seconds", options: [
    ["1 second"], ["5 seconds"], ["10 seconds"], ["15 seconds"], ["30 seconds"], ["45 seconds"],
  ] },
  { name: "Minutes", options: [
    ["1 minute", "1min"], ["2 minutes"], ["3 minutes"], ["5 minutes", "5min"],
    ["10 minutes"], ["15 minutes", "15min"], ["30 minutes", "30min"], ["45 minutes"],
  ] },
  { name: "Hours", options: [["1 hour", "1h"], ["2 hours"], ["4 hours"]] },
  { name: "Days", options: [["1 day"], ["1 week"], ["1 month"], ["12 months"]] },
];

export default function TimeframePicker({ interval, onChange }: {
  interval: Timeframe;
  onChange: (value: Timeframe) => void;
}) {
  const [open, setOpen] = useState(false);
  const selected = useRef<HTMLButtonElement>(null);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger className="chart-timeframe" aria-label={`Chart timeframe: ${TIMEFRAMES[interval].label}`}>
        {TIMEFRAMES[interval].label}
      </PopoverTrigger>
      <PopoverContent className="timeframe-menu" aria-label="Chart timeframe" align="start"
        alignOffset={-6} sideOffset={-36} animation="none" initialFocus={selected}>
        <div className="timeframe-list">
          <Button variant="unstyled" type="button" disabled title="Custom intervals are unavailable">
            <Plus size={20} strokeWidth={1.4} /> Add custom interval…
          </Button>
          {groups.map(({ name, options }) => (
            <details open key={name}>
              <summary>{name}<ChevronUp size={13} aria-hidden="true" /></summary>
              {options.map(([label, value]) => (
                <Button key={label} variant="unstyled" type="button"
                  ref={value === interval ? selected : undefined}
                  aria-pressed={value === interval} disabled={!value}
                  title={value ? undefined : "Unavailable for this chart"}
                  onClick={() => {
                    if (!value) return;
                    setOpen(false);
                    onChange(value);
                  }}>
                  {label}
                </Button>
              ))}
            </details>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}
