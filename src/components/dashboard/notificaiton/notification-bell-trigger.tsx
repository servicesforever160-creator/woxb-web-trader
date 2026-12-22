"use client";

import { forwardRef, type ComponentPropsWithoutRef } from "react";
import { Bell } from "lucide-react";
import { HeaderBtn } from "../btn";

type NotificationBellTriggerProps = ComponentPropsWithoutRef<typeof HeaderBtn> & {
    unreadCount: number;
};

export const NotificationBellTrigger = forwardRef<
    HTMLButtonElement,
    NotificationBellTriggerProps
>(function NotificationBellTrigger({ unreadCount, className, ...props }, ref) {
    return (
        <HeaderBtn
            ref={ref}
            aria-label={unreadCount > 0 ? `Notifications, ${unreadCount} unread` : "Notifications"}
            title="Notifications"
            {...props}
            className={`
                group/notification
                relative
                flex size-8
                items-center justify-center
                overflow-visible
                rounded-lg
                border border-border
                bg-card
                dark:border-primary/15
                dark:bg-card
                text-muted-foreground
                shadow-none
                transition-[border-color,color,box-shadow]
                duration-150
                hover:border-primary/30
                hover:text-primary
                hover:shadow-[0_3px_10px_rgba(16,24,40,0.08)]
                ${className ?? ""}
            `}
        >
            <Bell
                className="
                    size-3.5
                    transition-transform
                    duration-150
                    group-hover/notification:rotate-[8deg]
                "
            />

            {unreadCount > 0 && (
                <>
                    <span
                        className="
                        absolute
                        right-0.5
                        top-0.5
                        flex
                        min-w-3.5
                        h-3.5
                        items-center
                        justify-center
                        rounded-full
                        bg-primary
                        px-0.5
                        text-[8px]
                        font-bold
                        text-primary-foreground
                        dark:text-background
                        ring-2
                        ring-card
                    "
                    >
                        {unreadCount > 99 ? "99+" : unreadCount}
                    </span>
                </>
            )}
        </HeaderBtn>
    );
});
