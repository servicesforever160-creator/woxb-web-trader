import { Check, ChevronDown, ChevronUp, Plus, Star } from "lucide-react";
import { useRef, useState } from "react";
import { Button } from "@/src/components/ui/button";
import { TabNav } from "@/src/components/ui/tabs";
import { Popover, PopoverContent, PopoverTrigger } from "@/src/components/ui/popover";
import { TIMEFRAMES } from "../constants/chart";
import type { Timeframe } from "../types/chart";
import "./TimeframePicker.css";

// Favorites include the full menu, but only mapped intervals can request candles.
const groups: { name: string; options: [value: string, name: string][] }[] = [
  { name: "Seconds", options: [
    ["1s", "1 second"], ["5s", "5 seconds"], ["10s", "10 seconds"],
    ["15s", "15 seconds"], ["30s", "30 seconds"], ["45s", "45 seconds"],
  ] },
  { name: "Minutes", options: [
    ["1min", "1 minute"], ["2min", "2 minutes"], ["3min", "3 minutes"], ["5min", "5 minutes"],
    ["10min", "10 minutes"], ["15min", "15 minutes"], ["30min", "30 minutes"], ["45min", "45 minutes"],
  ] },
  { name: "Hours", options: [["1h", "1 hour"], ["2h", "2 hours"], ["4h", "4 hours"]] },
  { name: "Days", options: [["1D", "1 day"], ["1W", "1 week"], ["1M", "1 month"], ["12M", "12 months"]] },
];

function available(value: string): value is Timeframe {
  return Object.hasOwn(TIMEFRAMES, value);
}

const maxPinned = 5;
const defaults = Object.keys(TIMEFRAMES).slice(0, maxPinned);
const intervals = groups.flatMap(group => group.options.map(([value, name]) => ({
  value,
  label: available(value) ? TIMEFRAMES[value].label : value.replace("min", "m"),
  disabled: !available(value),
  title: available(value) ? name : name + " (unavailable for this chart)",
})));

function readPinned(key: string): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(key) ?? "null");
    if (Array.isArray(saved)) {
      const valid = [...new Set(saved)].filter(value => intervals.some(tab => tab.value === value));
      if (valid.length || !saved.length) return valid.slice(0, maxPinned);
    }
  } catch {
    // Keep all intervals available when browser storage is blocked or invalid.
  }
  return defaults;
}

export default function TimeframePicker({ accountId, interval, onChange }: {
  accountId?: string;
  interval: Timeframe;
  onChange: (value: Timeframe) => void;
}) {
  const storageKey = "woxb.chart.pinnedIntervals:" + (accountId ?? "guest");
  const [pinned, setPinned] = useState(() => readPinned(storageKey));
  const [open, setOpen] = useState(false);
  const selected = useRef<HTMLButtonElement>(null);
  const anchor = useRef<HTMLDivElement>(null);
  const full = pinned.length >= maxPinned;
  const tabs = intervals.filter(tab => pinned.includes(tab.value));

  function savePinned(next: string[]) {
    if (next.length > maxPinned) return;
    setPinned(next);
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      // The toolbar can still be customised while this chart is open.
    }
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <div className="chart-intervals" ref={anchor} data-chevron-only={full || pinned.includes(interval)}>
        {pinned.length > 0 && (
          <TabNav className="chart-interval-tabs" label="Chart intervals" tabs={tabs} value={interval}
            onChange={value => { if (available(value)) onChange(value); }} />
        )}
        <PopoverTrigger className="chart-timeframe" title="Choose and pin timeframes"
          aria-label={`Chart timeframe: ${TIMEFRAMES[interval].label}`}>
          <span>{TIMEFRAMES[interval].label}</span>
          <ChevronDown aria-hidden />
        </PopoverTrigger>
      </div>
      <PopoverContent anchor={anchor} className="timeframe-menu" aria-label="Chart timeframe"
        collisionAvoidance={{ side: "flip", align: "shift", fallbackAxisSide: "none" }}
        align="start" sideOffset={6} initialFocus={selected}>
        <div className="timeframe-list">
          <Button variant="unstyled" type="button" disabled title="Custom intervals are unavailable">
            <Plus size={18} aria-hidden /> Add custom interval…
          </Button>
          {groups.map(group => (
            <details open key={group.name}>
              <summary>{group.name}<ChevronUp size={14} aria-hidden /></summary>
              {group.options.map(([value, name]) => {
                const active = value === interval;
                const favorite = pinned.includes(value);
                const blocked = full && !favorite;
                const action = favorite ? "Remove " + name + " from toolbar" : "Pin " + name + " to toolbar";
                return (
                  <div key={value} className="timeframe-row" data-active={active}>
                    <Button variant="unstyled" type="button" className="timeframe-option"
                      ref={active ? selected : undefined} aria-pressed={active} disabled={!available(value)}
                      title={available(value) ? undefined : "Unavailable for this chart"}
                      onClick={() => {
                        if (!available(value)) return;
                        setOpen(false);
                        onChange(value);
                      }}>
                      {name}
                      {active && <Check size={16} aria-hidden />}
                    </Button>
                    <Button variant="unstyled" type="button" className="timeframe-star"
                      disabled={blocked} aria-label={action} aria-pressed={favorite}
                      title={blocked ? `Maximum ${maxPinned} favorites. Unstar a timeframe first.` : action}
                      onClick={() => savePinned(favorite ? pinned.filter(item => item !== value) : [...pinned, value])}>
                      <Star size={16} fill={favorite ? "currentColor" : "none"} aria-hidden />
                    </Button>
                  </div>
                );
              })}
            </details>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}
