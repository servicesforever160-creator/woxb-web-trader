import { Avatar, AvatarFallback } from "@/src/components/ui/avatar";
import { ChevronRight, UserRound, type LucideIcon } from "lucide-react";
import { cn } from "@/src/lib/utils";
import { PrivacyMask } from "./privacy/privacy-mask";
import type { ReactNode } from "react";

type ProfileMenuItemProps = {
    icon: LucideIcon;
    label: string;
    onClick?: () => void;
    variant?: "default" | "destructive";
    children?: ReactNode;
};

export function ProfileMenuItem({
    icon: Icon,
    label,
    onClick,
    variant = "default",
    children,
}: ProfileMenuItemProps) {
    const isDestructive = variant === "destructive";
    const Trigger = children ? "summary" : "button";

    const trigger = (
        <Trigger
            type={children ? undefined : "button"}
            onClick={onClick}
            className={cn(
                "group/item flex min-h-10 w-full cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-medium outline-none transition-colors",
                isDestructive
                    ? "text-destructive hover:bg-destructive/10 focus-visible:bg-destructive/10"
                    : "text-foreground/80 hover:bg-primary/[0.06] hover:text-foreground focus-visible:bg-primary/[0.06]"
            )}
        >
            <span
                className={cn(
                    "flex size-7 shrink-0 items-center justify-center rounded-lg transition-colors",
                    isDestructive
                        ? "bg-destructive/10 text-destructive group-hover/item:bg-destructive/20"
                        : "bg-muted/60 text-muted-foreground group-hover/item:bg-primary/10 group-hover/item:text-primary"
                )}
            >
                <Icon aria-hidden="true" className="size-3.5" strokeWidth={1.7} />
            </span>

            <span className="flex-1 truncate text-left">{label}</span>

            <ChevronRight aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground/50 group-open:rotate-90" />
        </Trigger>
    );
    return children ? (
        <details name="profile-action" className="group">
            {trigger}
            <p className="px-3 pb-2 text-xs text-muted-foreground">{children}</p>
        </details>
    ) : trigger;
}


type ProfileMenuHeaderProps = {
    displayName: string;
    email?: string;
    initials: string;
    hidden?: boolean;
};

export function ProfileMenuHeader({
    displayName,
    email,
    initials,
    hidden = false,
}: ProfileMenuHeaderProps) {
    return (
        <div className="flex items-center gap-3 px-4 py-3.5">
            <Avatar className="size-10 ring-1 ring-primary/20">
                <AvatarFallback className="bg-primary/[0.08] text-xs font-semibold text-foreground">
                    {hidden ? <UserRound aria-hidden="true" className="size-4" /> : initials}
                </AvatarFallback>
            </Avatar>

            <div className="min-w-0 flex-1">
                {hidden ? (
                    <>
                        <p className="text-xs font-semibold"><PrivacyMask label="Name hidden" /></p>
                        <p className="mt-0.5 text-[11px]"><PrivacyMask label="Email hidden" placeholder="Private email" /></p>
                    </>
                ) : displayName && (
                    <p className="truncate text-xs font-semibold text-foreground">
                        {displayName}
                    </p>
                )}
                {!hidden && email && (
                    <p className="mt-0.5 truncate text-[11px] text-muted-foreground">{email}</p>
                )}
            </div>
        </div>
    );
}
