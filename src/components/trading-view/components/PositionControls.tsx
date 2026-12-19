import { OptionSelect } from "@/src/components/ui/option-select";
import { Slider } from "@/src/components/ui/data-table/number-slider";
import { Label } from "@/src/components/ui/label";
import { Input } from "@/src/components/ui/input";
import { Button } from "@/src/components/ui/button";
import { useState } from "react";
import { PaintBucket } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/src/components/ui/popover";
import type { ChartDrawing, LineStyle } from "../types/chartDrawings";
import { STOP_COLOR, TARGET_COLOR } from "../utils/positionDrawing";

export type DrawingPatch = Partial<Pick<ChartDrawing, "style" | "caption" | "locked" | "points" | "position">>;

type Props = {
  drawing: ChartDrawing;
  onChange: (patch: DrawingPatch) => void;
};

export default function PositionControls({ drawing, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  const { style = {}, position, locked, points } = drawing;
  if (!position) return null;
  const { balance, risk, precision, quantityPrecision } = position;
  const update = (patch: LineStyle) => onChange({ style: { ...style, ...patch } });
  const tick = 10 ** -precision;
  return (
    <>
      {(["Target", "Stop"] as const).map(name => {
        const target = name === "Target";
        const color = target ? style.targetColor ?? TARGET_COLOR : style.stopColor ?? STOP_COLOR;
        const opacity = (target ? style.targetOpacity : style.stopOpacity) ?? 0.2;
        return (
          <Popover key={name}>
            <PopoverTrigger className="editor-swatch" aria-label={name + " fill"} title={name + " fill"} disabled={locked}>
              <PaintBucket />
              <i className="position-swatch"><span style={{ background: color, opacity }} /></i>
            </PopoverTrigger>
            <PopoverContent className="line-editor-popover">
              <Label inline>{name} color<Input embedded type="color" value={color}
                onChange={event => update(target ? { targetColor: event.target.value } : { stopColor: event.target.value })} />
              </Label>
              <Label inline>Opacity {Math.round(opacity * 100)}%
                <Slider step={1} label={name + " opacity"} min={0} max={100} value={Math.round(opacity * 100)}
                  onChange={value => {
                    const fraction = value / 100;
                    update(target ? { targetOpacity: fraction } : { stopOpacity: fraction });
                  }} />
              </Label>
            </PopoverContent>
          </Popover>
        );
      })}
      <Popover open={open} onOpenChange={value => { setOpen(value); setError(""); }}>
        <PopoverTrigger aria-label="Position inputs" title="Position inputs" disabled={locked}>
          <svg viewBox="0 0 24 24" stroke="currentColor" fill="none">
            <path d="M13 22H2V2H22V13 M4 14l5-4 5 3 6-5 M7 6h2 M19 15v8 M15 19h8" />
          </svg>
        </PopoverTrigger>
        <PopoverContent className="line-editor-popover position-inputs">
          <form onSubmit={event => {
            event.preventDefault();
            const data = new FormData(event.currentTarget);
            const value = (name: string) => Number(data.get(name));
            const [entry, target, stop] = ["Entry", "Target", "Stop"].map(value);
            const direction = drawing.tool === "Long Position" ? 1 : -1;
            if (direction * (target - entry) <= 0 || direction * (entry - stop) <= 0) {
              setError(direction === 1 ? "Target must be above entry and stop below." : "Target must be below entry and stop above.");
              return;
            }
            if (value("risk") > value("balance")) {
              setError("Risk cannot exceed the simulated balance.");
              return;
            }
            onChange({
              points: points.map((p, i) => ({ ...p, price: [entry, target, stop][i] })),
              position: { precision, balance: value("balance"), risk: value("risk"), quantityPrecision: value("digits") },
            });
            setOpen(false);
          }}>
            <strong>{drawing.tool} · Simulation</strong>
            <Label inline>Account size<Input embedded name="balance" type="number" min="0.01" step="0.01" required defaultValue={balance} /></Label>
            <Label inline>Risk amount<Input embedded name="risk" type="number" min="0.01" step="0.01" required defaultValue={risk} /></Label>
            {["Entry", "Target", "Stop"].map((name, i) => (
              <Label inline key={name}>{name}<Input embedded name={name} type="number" min={tick} step={tick}
                required defaultValue={points[i].price.toFixed(precision)} /></Label>
            ))}
            <Label inline>Qty decimals<OptionSelect label="Qty decimals" name="digits" defaultValue={quantityPrecision} options={[0, 1, 2, 3, 4]} /></Label>
            <small>Qty is rounded down for display. Amounts use the full risk budget. P&amp;L shows the price change per unit.</small>
            {error && <p role="alert">{error}</p>}
            <Button size="sm" type="submit">Apply to drawing</Button>
          </form>
        </PopoverContent>
      </Popover>
    </>
  );
}
