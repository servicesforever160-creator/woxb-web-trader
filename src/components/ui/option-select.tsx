"use client";

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./select";

interface OptionSelectProps<T extends string | number> {
  label: string;
  options: readonly T[];
  format?: (option: T) => string;
  value?: T;
  defaultValue?: T;
  name?: string;
  disabled?: boolean;
  className?: string;
  contentClassName?: string;
  onChange?: (value: T) => void;
}

export function OptionSelect<T extends string | number>({
  label, options, format = String, value, defaultValue, name, disabled, className, contentClassName, onChange,
}: OptionSelectProps<T>) {
  return (
    <Select<T> value={value} defaultValue={defaultValue} name={name} disabled={disabled}
      onValueChange={next => { if (next !== null && next !== value) onChange?.(next); }}>
      <SelectTrigger type="button" aria-label={label} className={className}>
        <SelectValue>{selected => selected == null ? "" : format(selected)}</SelectValue>
      </SelectTrigger>
      <SelectContent sideOffset={4} className={contentClassName}>
        {options.map(option => <SelectItem key={option} value={option}>{format(option)}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}
