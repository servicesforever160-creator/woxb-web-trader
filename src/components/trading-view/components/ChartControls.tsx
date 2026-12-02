import { CandlestickChart, LayoutGrid } from "lucide-react";
import { Button } from "@/src/components/ui/button";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/src/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger } from "@/src/components/ui/select";
import { CHART_TYPES } from "../constants/chart";
import type { ChartSettings } from "../types/chart";
import IndicatorPicker from "./IndicatorPicker";

export default function ChartControls({ settings, onChange }: {
  settings: ChartSettings;
  onChange: (settings: ChartSettings) => void;
}) {
  return (
    <div className="chart-controls">
      <Select value={settings.type} onValueChange={(type) => {
        if (type) onChange({ ...settings, type });
      }}>
        <SelectTrigger size="sm" className="chart-control-trigger" aria-label={`Chart type: ${CHART_TYPES[settings.type]}`}>
          <CandlestickChart className="size-4" />
        </SelectTrigger>
        <SelectContent>
          {Object.entries(CHART_TYPES).map(([type, label]) => (
            <SelectItem key={type} value={type}>{label}</SelectItem>
          ))}
        </SelectContent>
      </Select>

      <IndicatorPicker settings={settings} onChange={onChange} />

      <Popover>
        <PopoverTrigger
          aria-label="Custom indicators"
          title="Custom indicators"
          render={<Button variant="ghost" size="icon-xs" className="chart-control-trigger" />}
        >
          <LayoutGrid className="size-4" />
        </PopoverTrigger>
        <PopoverContent align="start" className="w-56">
          <PopoverTitle>Custom moving average</PopoverTitle>
          <form className="mt-2 grid gap-2" onSubmit={(event) => {
            event.preventDefault();
            const period = Number(new FormData(event.currentTarget).get("period"));
            if (Number.isInteger(period) && period >= 2 && period <= 200) {
              onChange({ ...settings, customPeriod: period });
            }
          }}>
            <label className="grid gap-1">
              Period (candles)
              <input
                name="period"
                type="number"
                min={2}
                max={200}
                required
                defaultValue={settings.customPeriod ?? 50}
                className="rounded border border-input bg-background px-2 py-1"
              />
            </label>
            <Button type="submit" size="xs">Apply</Button>
            {settings.customPeriod !== null && (
              <Button type="button" variant="ghost" size="xs" onClick={() => onChange({ ...settings, customPeriod: null })}>
                Remove SMA ({settings.customPeriod})
              </Button>
            )}
          </form>
        </PopoverContent>
      </Popover>
    </div>
  );
}
