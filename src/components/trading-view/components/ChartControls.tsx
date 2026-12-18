import { CandlestickChart } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger } from "@/src/components/ui/select";
import { CHART_TYPES } from "../constants/chart";
import type { ChartSettings } from "../types/chart";
import IndicatorPicker from "./IndicatorPicker";

export default function ChartControls({ settings, onChange, onOpenScript }: {
  settings: ChartSettings;
  onOpenScript: (id?: string) => void;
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

      <IndicatorPicker settings={settings} onChange={onChange} onOpenScript={onOpenScript} />
    </div>
  );
}
