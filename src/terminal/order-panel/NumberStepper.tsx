import { Minus, Plus } from "lucide-react";
import type { InputHTMLAttributes, ReactNode } from "react";

type NumberStepperProps = InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  increment: number;
  disableStep?: boolean;
  value: string;
  onValueChange: (value: string) => void;
  children?: ReactNode;
};

export default function NumberStepper({ label, increment, disableStep, children, value, onValueChange, ...input }: NumberStepperProps) {
  function adjust(direction: number) {
    const next = Number((Number(value) + direction * increment).toFixed(8));
    if (next > 0) onValueChange(String(next));
  }
  const disabled = input.disabled || disableStep;
  return (
    <div className="order-number">
      <input {...input} value={value} onChange={(event) => onValueChange(event.target.value)} aria-label={label} type="number" inputMode="decimal" min="0.00000001" step="any" />
      {children}
      <button type="button" disabled={disabled} aria-label={"Decrease " + label} onClick={() => adjust(-1)}><Minus size={15} /></button>
      <button type="button" disabled={disabled} aria-label={"Increase " + label} onClick={() => adjust(1)}><Plus size={15} /></button>
    </div>
  );
}
