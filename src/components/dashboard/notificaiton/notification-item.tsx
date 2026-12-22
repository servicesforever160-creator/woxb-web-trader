"use client";

import { Notification } from "@/src/types/notification";
import { Bell } from "lucide-react";

export function NotificationItem({
    notification,
    unread,
    onRead,
    formatTime,
}: {
    notification: Notification;
    unread: boolean;
    onRead: (id: string) => void;
    formatTime: (date: string) => string;
}) {
    return (
        <button
            type="button"
            data-notification-id={notification.id}
            data-is-read={notification.is_read}
            onClick={() => onRead(notification.id)}
            className={`
                group
                flex
                w-full
                gap-3
                rounded-lg
                px-3
                py-3
                text-left
                transition-colors
                hover:bg-muted/40
                ${unread ? "bg-primary/5" : ""}
            `}
        >
            <div
                className={`
                    flex
                    size-8
                    shrink-0
                    items-center
                    justify-center
                    rounded-lg
                    transition-colors
                    ${unread
                        ? "bg-primary text-primary-foreground"
                        : "bg-muted text-muted-foreground"
                    }
                `}
            >
                <Bell className="size-3.5" />
            </div>

            <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-2">
                    <p
                        className={`
                            text-sm
                            leading-tight
                            ${unread
                                ? "font-semibold text-foreground"
                                : "font-medium text-muted-foreground"
                            }
                        `}
                    >
                        {notification.title}
                    </p>

                    <span className="shrink-0 text-xs text-muted-foreground">
                        {unread ? "Mark read" : formatTime(notification.created_at)}
                    </span>
                </div>

                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                    {notification.description}
                </p>
            </div>
        </button>
    );
}