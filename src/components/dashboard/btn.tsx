import { cn } from "@/src/lib/utils"
import type { ComponentPropsWithRef } from "react"

export const HeaderBtn = ({ children, className, type = "button", ...props }: ComponentPropsWithRef<"button">) => {
    return (
        <button type={type} {...props} className={cn(
            "header-btn inline-flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-xl border border-border/80 bg-card p-0 text-muted-foreground transition-colors",
            "hover:border-primary/30 hover:bg-primary/[0.06] hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 disabled:pointer-events-none disabled:opacity-50",
            className
        )}>
            {children}
        </button>
    )
}
