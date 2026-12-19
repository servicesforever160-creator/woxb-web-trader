import { InputGroup, InputGroupInput, InputGroupButton } from "@/src/components/ui/input-group";
import { Minus, Plus } from "lucide-react";
import type { InputHTMLAttributes, ReactNode } from "react";

type NumberStepperProps = InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  increment: number;
  disableStep?: boolean;
  stepBase?: number;
  value: string;
  onValueChange: (value: string) => void;
  children?: ReactNode;
};

export default function NumberStepper({ label, increment, disableStep, stepBase = 0, children, value, onValueChange, ...input }: NumberStepperProps) {
  function adjust(direction: number) {
    const next = Number(((value ? Number(value) : stepBase) + direction * increment).toFixed(8));
    if (next > 0) onValueChange(String(next));
  }
  const disabled = input.disabled || disableStep;
  return (
    <InputGroup className="order-number has-disabled:opacity-100" aria-label={label}>
      <InputGroupInput {...input} value={value} onChange={(event) => onValueChange(event.target.value)} aria-label={label} type="number" inputMode="decimal" min="0.00000001" step="any" />
      {children}
      <InputGroupButton className="rounded-none" type="button" size="icon-xs" disabled={disabled} aria-label={"Decrease " + label} onClick={() => adjust(-1)}><Minus size={15} /></InputGroupButton>
      <InputGroupButton className="rounded-none" type="button" size="icon-xs" disabled={disabled} aria-label={"Increase " + label} onClick={() => adjust(1)}><Plus size={15} /></InputGroupButton>
    </InputGroup>
  );
}
