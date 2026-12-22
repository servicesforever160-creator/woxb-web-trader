import { OptionSelect } from "@/src/components/ui/option-select";
import { Label } from "@/src/components/ui/label";
import { useState, type Ref } from "react";
import { Braces, Eye, EyeOff, Settings2, X } from "lucide-react";
import { useScripts } from "@/src/terminal/scripts/ScriptWorkspace";
import { Button } from "@/src/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTitle, DialogTrigger } from "@/src/components/ui/dialog";
import { Input } from "@/src/components/ui/input";
import { DEFAULT_MACD_INPUTS, INDICATORS } from "../constants/indicators";
import type { IndicatorId } from "../constants/indicators";
import type { ChartSettings } from "../types/chart";
import type { MacdInputs } from "../types/indicators";

const MACD_LENGTHS = { fast: "Fast length", slow: "Slow length", signal: "Signal length" } as const;
const MACD_SOURCES = ["open", "high", "low", "close"] as const;

type IndicatorLegendProps = {
  settings: ChartSettings;
  onChange: (settings: ChartSettings) => void;
};

export default function IndicatorLegend({ settings, onChange, onOpenScript, volumeLegend, volumeTitle }: IndicatorLegendProps & {
  onOpenScript: (id: string) => void;
  volumeLegend: Ref<HTMLUListElement>;
  volumeTitle?: string;
}) {
  const scripts = useScripts();
  const locked = scripts.chartLocks.indicators;
  if (!settings.indicators.length && !scripts.hasCustomIndicators) return null;

  const hiddenIndicators = settings.hiddenIndicators ?? [];
  const macd = settings.macdInputs ?? DEFAULT_MACD_INPUTS;

  function indicatorRow(id: IndicatorId) {
    const { label, period } = INDICATORS[id];
    const length = settings.indicatorPeriods?.[id] ?? period;
    const hidden = hiddenIndicators.includes(id);
    const inputs = id === "vwma" ? `${length} close 0` : id === "macd"
      ? [macd.fast, macd.slow, macd.signal, macd.source].join(" / ")
      : length;
    const shortLabel = id === "volume24h" ? volumeTitle ?? "24H vol"
      : id === "vwap" ? "VWAP Session" : id === "volumeDelta" ? "Volume delta · Estimate"
      : id === "fvg" ? "Fair Value Gap" : id === "customSma" ? "Custom SMA" : label.match(/\(([^)]+)\)$/)?.[1] ?? label;

    return (
      <li key={id} className="chart-indicator-row" data-study={id}>
        <span className="truncate" title={label} data-hidden={hidden}>{shortLabel}</span>
        {inputs !== undefined && id !== "fvg" && <span className="text-muted-foreground">{inputs}</span>}
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          aria-label={`${hidden ? "Show" : "Hide"} ${label}`}
          onClick={() => onChange({
            ...settings,
            hiddenIndicators: hidden
              ? hiddenIndicators.filter((item) => item !== id)
              : [...hiddenIndicators, id],
          })}
        >
          {hidden ? <EyeOff /> : <Eye />}
        </Button>
        {!locked && (length !== undefined || id === "macd") && (
          <IndicatorSettings id={id} length={length} settings={settings} onChange={onChange} />
        )}
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          aria-label={`Remove ${label}`}
          disabled={locked}
          onClick={() => onChange({
            ...settings,
            indicators: settings.indicators.filter((item) => item !== id),
            hiddenIndicators: hiddenIndicators.filter((item) => item !== id),
          })}
        >
          <X />
        </Button>
      </li>
    );
  }

  const main = settings.indicators.filter(id => id !== "volume24h" || !volumeTitle);
  return (
    <>
      {(main.length > 0 || scripts.hasCustomIndicators) && (
        <ul className="chart-indicator-legend" aria-label="Applied indicators">
          {scripts.applied.map(({ id, definition, hidden }) => (
            <li key={id} className="chart-indicator-row">
              <span className="truncate" data-hidden={hidden}>{definition.label}</span>
              <Button variant="ghost" size="icon-xs" aria-label={(hidden ? "Show " : "Hide ") + definition.label}
                onClick={() => scripts.toggle(id)}>{hidden ? <EyeOff /> : <Eye />}</Button>
              <Button variant="ghost" size="icon-xs" disabled={locked} aria-label={"Edit " + definition.label}
                onClick={() => onOpenScript(id)}><Braces /></Button>
              <Button variant="ghost" size="icon-xs" disabled={locked} aria-label={"Remove " + definition.label}
                onClick={() => scripts.remove(id)}><X /></Button>
            </li>
          ))}
          {scripts.pineIndicators.map(({ custom_indicator_id }) => {
            const label = scripts.files.find(({ id, remoteId }) => id === custom_indicator_id || remoteId === custom_indicator_id)
              ?.name || "Pine indicator";
            return (
              <li key={custom_indicator_id} className="chart-indicator-row">
                <span className="truncate" title="Pine Script cannot be rendered by this chart">{label}</span>
                <Button variant="ghost" size="icon-xs" disabled={locked} aria-label={"Remove " + label}
                  onClick={() => scripts.remove(custom_indicator_id)}><X /></Button>
              </li>
            );
          })}
          {main.map(indicatorRow)}
        </ul>
      )}
      {volumeTitle && (
        <ul ref={volumeLegend} className="chart-indicator-legend chart-volume-legend" aria-label="Volume indicator">
          {indicatorRow("volume24h")}
        </ul>
      )}
    </>
  );
}

function IndicatorSettings({ id, length, settings, onChange }: IndicatorLegendProps & {
  id: IndicatorId;
  length?: number;
}) {
  const [open, setOpen] = useState(false);
  const { label } = INDICATORS[id];
  const macd = settings.macdInputs ?? DEFAULT_MACD_INPUTS;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger
        aria-label={`Settings for ${label}`}
        render={<Button type="button" variant="ghost" size="icon-xs" />}
      >
        <Settings2 />
      </DialogTrigger>
      <DialogContent>
        <DialogTitle className="pr-8">{label}</DialogTitle>
        <form className="grid gap-4" onSubmit={(event) => {
          event.preventDefault();
          const fields = new FormData(event.currentTarget);

          if (id === "macd") {
            onChange({
              ...settings,
              macdInputs: {
                fast: Number(fields.get("fast")),
                slow: Number(fields.get("slow")),
                signal: Number(fields.get("signal")),
                source: fields.get("source") as MacdInputs["source"],
              },
            });
          } else {
            onChange({
              ...settings,
              indicatorPeriods: { ...settings.indicatorPeriods, [id]: Number(fields.get("length")) },
            });
          }
          setOpen(false);
        }}>
          {id === "macd" ? (
            <>
              {Object.entries(MACD_LENGTHS).map(([name, title]) => (
                <LengthInput key={name} name={name} label={title} value={macd[name as keyof typeof MACD_LENGTHS]} />
              ))}
              <Label inline className="grid gap-1.5">
                Price source
                <OptionSelect label="Source" name="source" defaultValue={macd.source} options={MACD_SOURCES} className="w-full capitalize" />
              </Label>
            </>
          ) : id === "fvg" ? (
            <Label inline className="grid gap-1.5">
              Extend boxes (bars)
              <Input name="length" type="number" min={0} max={500} step={1} required defaultValue={length} />
            </Label>
          ) : (
            <LengthInput name="length" label="Length (candles)" value={length} />
          )}
          <div className="flex justify-end gap-2">
            <DialogClose render={<Button type="button" variant="outline" size="sm" />}>Cancel</DialogClose>
            <Button type="submit" size="sm">Apply</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function LengthInput({ name, label, value }: { name: string; label: string; value?: number }) {
  return (
    <Label inline className="grid gap-1.5">
      {label}
      <Input name={name} type="number" min={2} max={500} step={1} required defaultValue={value} />
    </Label>
  );
}
