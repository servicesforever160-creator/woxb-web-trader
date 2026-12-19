"use client";

import { Slider as SliderPrimitive } from "@base-ui/react/slider";

export function Slider({ value, onChange, min, max, step, disabled, showValue = false, label, valueText }: {
    value: number;
    onChange: (value: number) => void;
    min: number;
    max: number;
    step: number;
    disabled?: boolean;
    showValue?: boolean;
    label: string;
    valueText?: string;
}) {
    return (
        <SliderPrimitive.Root value={value} onValueChange={(next) => onChange(next)} min={min} max={max} step={step} disabled={disabled} data-slot="slider" className="w-full data-[disabled]:opacity-50">
            {showValue && <SliderPrimitive.Value className="mb-2 block text-xs text-muted-foreground" />}
            <SliderPrimitive.Control className="relative flex h-5 w-full cursor-pointer touch-none items-center">
                <SliderPrimitive.Track className="relative h-1 w-full rounded-full bg-border">
                    <SliderPrimitive.Indicator className="rounded-full bg-primary" />
                    <SliderPrimitive.Thumb aria-label={label} aria-valuetext={valueText}
                        className="size-3.5 rounded-full border-2 border-card bg-primary shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40" />
                </SliderPrimitive.Track>
            </SliderPrimitive.Control>
        </SliderPrimitive.Root>
    );
}
