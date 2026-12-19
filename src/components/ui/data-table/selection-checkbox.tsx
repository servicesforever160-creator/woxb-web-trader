"use client";

import { useState } from "react";
import { Button } from "@/src/components/ui/button";
import { AnimatePresence, motion } from "framer-motion";

import { cn } from "@/src/lib/utils";

type SelectionCheckboxProps = {
    checked?: boolean;
    defaultChecked?: boolean;
    name?: string;
    value?: string;
    indeterminate?: boolean;
    onCheckedChange?: (checked: boolean) => void;
    "aria-label"?: string;
    disabled?: boolean;
    className?: string;
};

export function SelectionCheckbox({
    checked: controlled,
    defaultChecked = false,
    name,
    value,
    indeterminate = false,
    onCheckedChange,
    "aria-label": ariaLabel,
    disabled = false,
    className,
}: SelectionCheckboxProps) {
    const [local, setLocal] = useState(defaultChecked);
    const checked = controlled ?? local;
    const active = checked || indeterminate;

    return (
        <>
            <Button variant="unstyled"
                type="button"
                role="checkbox"
                aria-checked={indeterminate ? "mixed" : checked}
                aria-label={ariaLabel}
                disabled={disabled}
                data-slot="selection-checkbox"
                onClick={(event) => {
                    event.stopPropagation();
                    if (controlled === undefined) setLocal(!checked);
                    onCheckedChange?.(!checked);
                }}
                onKeyDown={(event) => event.stopPropagation()}
                className={cn(
                    "relative inline-flex size-4 shrink-0 cursor-pointer items-center justify-center rounded-[5px] border outline-none",
                    "transition-colors duration-200 motion-reduce:transition-none",
                    "focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:ring-offset-1 focus-visible:ring-offset-card",
                    active
                        ? "border-primary bg-primary text-primary-foreground dark:text-background"
                        : "border-primary/80 bg-card hover:border-primary/50",
                    disabled && "cursor-not-allowed opacity-50",
                    className,
                )}
            >
                <AnimatePresence mode="wait" initial={false}>
                    {indeterminate ? (
                        <motion.span
                            key="indeterminate"
                            initial={{ scale: 0, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            exit={{ scale: 0, opacity: 0 }}
                            transition={{ duration: 0.12, ease: "easeOut" }}
                            className="absolute h-[1.5px] w-[7px] rounded-full bg-current"
                        />
                    ) : checked ? (
                        <motion.svg
                            key="check"
                            viewBox="0 0 16 16"
                            className="size-3 overflow-visible"
                            initial={false}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0, scale: 0.6 }}
                            transition={{ duration: 0.12, ease: "easeOut" }}
                        >
                            <motion.path
                                d="M3.5 8.5L6.5 11.5L12.5 4.5"
                                stroke="currentColor"
                                strokeWidth={2}
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                fill="none"
                                initial={{ pathLength: 0 }}
                                animate={{ pathLength: 1 }}
                                exit={{ pathLength: 0 }}
                                transition={{ duration: 0.18, ease: "easeOut" }}
                            />
                        </motion.svg>
                    ) : null}
                </AnimatePresence>
            </Button>
            {name && checked && <input type="hidden" name={name} value={value ?? "on"} disabled={disabled} />}
        </>
    );
}