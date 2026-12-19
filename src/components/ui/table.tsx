import type { ComponentProps } from "react";
import { cn } from "@/src/lib/utils";

// Keep the client table layout while the terminal owns live rows, drag handles and pagination.
export function Table({ className, ...props }: ComponentProps<"table">) {
  return <table data-slot="table" className={cn("w-full border-collapse text-left font-sans text-[13px] font-normal leading-5 tracking-normal", className)} {...props} />;
}

export function TableRow({ className, ...props }: ComponentProps<"tr">) {
  return <tr data-slot="table-row" className={cn(
    "border-b border-border/70 text-[13px] font-normal leading-5 text-foreground/85 transition-colors duration-200 last:border-b-0 hover:bg-muted/40 motion-reduce:transition-none",
    className,
  )} {...props} />;
}

export function TableHead({ className, ...props }: ComponentProps<"th">) {
  return <th scope="col" data-slot="table-head" className={cn(
    "whitespace-nowrap text-xs font-medium normal-case tracking-normal text-muted-foreground",
    className,
  )} {...props} />;
}

export function TableCell({ className, ...props }: ComponentProps<"td">) {
  return <td data-slot="table-cell" className={cn("whitespace-nowrap align-middle", className)} {...props} />;
}
