"use client";

import { cn } from "@/src/lib/utils";
import { FilterButtonTabs, type FilterButtonTabsProps } from "./filter-tabs";

export type { FilterButtonTab as TabItem } from "./filter-tabs";

type Props<T extends string> = Omit<FilterButtonTabsProps<T>, "loading" | "slot" | "label"> & {
    label: string;
};

export function TabNav<T extends string>({ className, buttonClassName, ...props }: Props<T>) {
    return <FilterButtonTabs<T> {...props} slot="tab-nav" className={cn("flex", className)}
        buttonClassName={cn("min-w-0 flex-1 px-2", buttonClassName)} />;
}
