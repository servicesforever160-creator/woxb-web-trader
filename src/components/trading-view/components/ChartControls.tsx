import { useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import { Button } from "@/src/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/src/components/ui/popover";
import { CHART_TYPES } from "../constants/chart";
import type { ChartSettings } from "../types/chart";
import IndicatorPicker from "./IndicatorPicker";
import type { TradingViewChartProps } from "../utils/tradingViewChart";

type ChartType = ChartSettings["type"];
const groups: ChartType[][] = [
  ["bars", "candles", "hollow", "volume", "hlcBars"],
  ["line", "markers", "step"],
  ["area", "hlcArea", "baseline"],
  ["columns", "highLow"],
  ["heikinAshi", "renko", "lineBreak", "kagi", "pointFigure"],
];

const icons: Record<ChartType, string> = {
  bars: "M7 4v16M3 17h4m0-10h4m5-3v16m-4-9h4m0 5h4",
  candles: "M8 2v4m0 12v4M6 6h4v12H6zM16 5v3m0 8v3m-2-11h4v8h-4z",
  hollow: "M8 2v4m0 12v4M6 6h4v12H6zM6 10l4-4m-4 8 4-4m-4 8 4-4M16 5v3m0 8v3m-2-11h4v8h-4z",
  volume: "M6 6v3m0 8v4M4 9h4v8H4zM15 2v3m0 13v3M11 5h8v13h-8z",
  hlcBars: "M7 4v16M7 7h4m5-3v16m0-5h4",
  line: "M1.5 18 9 9l6 6 7.5-10",
  markers: "M2 19l5-7m3 0 3 2m3 0 6-9M10 10a2 2 0 1 1-4 0 2 2 0 1 1 4 0M17 15a2 2 0 1 1-4 0 2 2 0 1 1 4 0",
  step: "M3 21h4V9h5v7h5V3h4",
  area: "M1 17l8-8 5 5 9-9M1 21 9 13l5 5 9-9M5 21l4-4 4 4m4-1 6-6m-2 7 2-2",
  hlcArea: "M3 12l6-6 5 5 7-7M3 16l6-6 5 5 7-7M3 20l6-6 5 5 7-7",
  baseline: "M1 12h22M2 18l1-2m2-3 4-7 3 5m1 2 2 4 1-2m2-4 1-2m2-3 1-2",
  columns: "M3 11h4v9H3zM10 5h4v15h-4zM17 14h4v6h-4z",
  highLow: "M5 5h4v14H5zM15 7h4v10h-4z",
  heikinAshi: "M6 3v3m-2 0h5v13H4zM16 2v3m-2 0h5v7h-5z",
  renko: "M4 15h5v6H4zM9 9h5v6H9zM14 3h5v6h-5z",
  lineBreak: "M3 10h5v8H3zM8 2h5v8H8zM13 10h5v12h-5z",
  kagi: "M3 15v5h5V3h4v12h4V6h4v12",
  pointFigure: "M4 4l4 4m0-4L4 8m0 2 4 4m0-4-4 4m0 2 4 4m0-4-4 4m13-16 4 4m0-4-4 4M14 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0m0 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0m7-6a2 2 0 1 1-4 0 2 2 0 1 1 4 0",
};

export function ChartIcon({ type }: { type: ChartType }) {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor"
      strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
      <path d={icons[type]} />
    </svg>
  );
}

export default function ChartControls({ settings, onChange, onOpenScript, chart }: {
  chart: TradingViewChartProps;
  settings: ChartSettings;
  onOpenScript: (id?: string) => void;
  onChange: (settings: ChartSettings) => void;
}) {
  const [open, setOpen] = useState(false);
  const selected = useRef<HTMLButtonElement>(null);
  const title = `Chart type: ${CHART_TYPES[settings.type]}`;
  return (
    <div className="chart-controls">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger className="chart-control-trigger" title={title} aria-label={title}>
          <ChartIcon type={settings.type} />
          <span className="chart-type-label">{CHART_TYPES[settings.type]}</span>
          <ChevronDown className="chart-type-chevron" aria-hidden />
        </PopoverTrigger>
        <PopoverContent className="chart-type-menu" aria-label="Chart type" align="start"
          sideOffset={6} initialFocus={selected}>
          <div className="chart-type-list">
            {groups.map(group => (
              <div key={group[0]}>
                {group.map(type => (
                  <Button key={type} variant="unstyled" type="button" aria-pressed={settings.type === type}
                    ref={settings.type === type ? selected : undefined}
                    onClick={() => {
                      setOpen(false);
                      if (settings.type !== type) onChange({ ...settings, type });
                    }}>
                    <ChartIcon type={type} />{CHART_TYPES[type]}
                  </Button>
                ))}
              </div>
            ))}
          </div>
        </PopoverContent>
      </Popover>

      <IndicatorPicker settings={settings} onChange={onChange} onOpenScript={onOpenScript} chart={chart} />
    </div>
  );
}
