"use client";

import { useId } from "react";
import { Button } from "./button";
import { motion } from "framer-motion";
import { cn } from "@/src/lib/utils";

export interface TabItem<T extends string> {
    value: T;
    label: string;
    disabled?: boolean;
    title?: string;
}

interface Props<T extends string> {
    tabs: readonly TabItem<T>[];
    label: string;
    className?: string;
    buttonClassName?: string;
    value: T;
    onChange?: (value: T) => void;
}

export function TabNav<T extends string>({ tabs, value, onChange, label, className, buttonClassName }: Props<T>) {
    const indicator = useId();
    return (
        <div role="group" aria-label={label} data-slot="tab-nav" className={cn("relative flex gap-1 rounded-lg bg-muted p-1", className)}>
            {tabs.map((tab) => {
                const isActive = tab.value === value;
                return (
                    <Button variant="unstyled"
                        key={tab.value}
                        type="button"
                        disabled={tab.disabled}
                        title={tab.title}
                        aria-pressed={isActive}
                        onClick={() => onChange?.(tab.value)}
                        className={cn(
                            "relative isolate flex-1 rounded-woxb-control px-2 text-sm font-medium transition-colors disabled:cursor-not-allowed",
                            isActive ? "text-foreground" : "text-muted-foreground enabled:hover:text-foreground",
                            buttonClassName
                        )}
                    >
                        {isActive ? (
                            <motion.span
                                layoutId={indicator} aria-hidden="true"
                                className="absolute inset-0 -z-10 rounded-[inherit] bg-card shadow-sm"
                                transition={{ type: "spring", stiffness: 420, damping: 32 }}
                            />
                        ) : null}
                        {tab.label}
                    </Button>
                );
            })}
        </div>
    );
}
