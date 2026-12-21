"use client"

import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@/src/lib/utils"
import { buttonVariants as clientVariants } from "./client-button";
import { Button as ClientButton} from "./client-button";
import { Spinner } from "./spinner";

const compactVariants = cva(
  "cursor-pointer group/button inline-flex shrink-0 items-center justify-center rounded-woxb-control border border-transparent bg-clip-padding text-sm font-medium tracking-normal whitespace-nowrap transition-all outline-none select-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 active:not-aria-[haspopup]:translate-y-px disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        unstyled: "",
        outline:
          "border-border bg-card text-foreground/70 hover:border-primary/30 hover:bg-primary/[0.04] hover:text-primary aria-expanded:border-primary/30 aria-expanded:bg-primary/[0.06] aria-expanded:text-primary dark:border-border dark:bg-card dark:text-foreground/75 dark:hover:border-primary/40 dark:hover:bg-primary/[0.06] dark:hover:text-primary cursor-pointer",
        secondary:
          "bg-secondary text-secondary-foreground hover:bg-[color-mix(in_oklch,var(--secondary),var(--foreground)_5%)] aria-expanded:bg-secondary aria-expanded:text-secondary-foreground",
        ghost:
          "hover:bg-muted hover:text-foreground aria-expanded:bg-muted aria-expanded:text-foreground dark:hover:bg-muted/50",
        destructive:
          "bg-destructive/10 cursor-pointer text-destructive hover:bg-destructive/20 focus-visible:border-destructive/40 focus-visible:ring-destructive/20 dark:bg-destructive/20 dark:hover:bg-destructive/30 dark:focus-visible:ring-destructive/40",
        destructive_fill:
          "bg-destructive cursor-pointer text-white hover:bg-destructive/70 focus-visible:border-destructive/40 focus-visible:ring-destructive/20 dark:bg-red-600 dark:hover:bg-red-600/50 dark:focus-visible:ring-destructive/40",
        warning: "bg-orange-500 cursor-pointer text-white hover:bg-orange-400 focus-visible:border-destructive/40 focus-visible:ring-destructive/20 dark:bg-destructive/20 dark:hover:bg-destructive/30 dark:focus-visible:ring-destructive/40",
        link: "text-primary underline-offset-4 hover:underline cursor-pointer",
        text: "text-primary cursor-pointer",
      },
      size: {
        default:
          "h-8 gap-1.5 px-2.5 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2",
        xs: "h-6 gap-1 px-2 text-xs has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3",
        sm: "h-7 gap-1 px-2.5 text-[0.8rem] has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 [&_svg:not([class*='size-'])]:size-3.5",
        lg: "h-9 gap-1.5 px-2.5 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2",
        icon: "size-8",
        "icon-xs":
          "size-6 [&_svg:not([class*='size-'])]:size-3",
        "icon-sm":
          "size-7",
        "icon-lg": "size-9",
      },
    },
    defaultVariants: {
      size: "default",
    },
  }
)

type ButtonStyle = VariantProps<typeof compactVariants> | VariantProps<typeof clientVariants>

function isClientVariant(variant: ButtonStyle["variant"]) {
  return variant === "default" || variant === "success" || variant === "purple"
}

function buttonVariants({ variant = "default", size }: ButtonStyle = {}) {
  // if (variant === "unstyled") return ""
  if (isClientVariant(variant)) {
    return clientVariants({ variant, size })
  }
  return compactVariants({ variant, size })
}

function Button({
  className,
  variant = "default",
  size = "default",
  loading = false,
  loadingText,
  disabled,
  children,
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants> & {
  loading?: boolean
  loadingText?: string
}) {
  const shine = isClientVariant(variant)
  if (variant === "default") {
    return <ClientButton 
    size={size} 
    loading={loading} 
    loadingText={loadingText} 
    disabled={disabled}
    children={children}
    {...props}
    />
  } else {
    return (
      <ButtonPrimitive
        data-slot="button"
        disabled={disabled || loading}
        aria-busy={loading || undefined}
        className={variant === "unstyled" ? className : cn(
          buttonVariants({ variant, size }),
          // shine && "woxb-shine relative overflow-hidden",
          className,
        )}
        {...props}
      >
        {loading ? <>{loadingText}<Spinner /></> : children}
      </ButtonPrimitive>
    )
  }
}

export { Button, buttonVariants }
