"use client";

import { Notification } from "@/src/types/notification";
import { NotificationItem } from "./notification-item";

export function NotificationsEarlierList({
    items,
    visibleCount,
    totalCount,
    onLoadMore,
    onItemRead,
    formatTime,
}: {
    items: Notification[];
    visibleCount: number;
    totalCount: number;
    onLoadMore: () => void;
    onItemRead: (id: string) => void;
    formatTime: (date: string) => string;
}) {
    if (items.length === 0) return null;

    const visible = items.slice(0, visibleCount);

    return (
        <div className="px-1 pb-1">
            <p className="px-3 pb-1 pt-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
                Earlier
            </p>

            {visible.map((notification) => (
                <NotificationItem
                    key={notification.id}
                    notification={notification}
                    unread={false}
                    onRead={onItemRead}
                    formatTime={formatTime}
                />
            ))}

            <div className="mt-1 border-t border-border pt-1">
                {visibleCount < totalCount ? (
                    <button
                        type="button"
                        onClick={onLoadMore}
                        className="
                            flex
                            h-8
                            w-full
                            items-center
                            justify-center
                            rounded-lg
                            text-xs
                            font-medium
                            text-muted-foreground
                            transition-colors
                            hover:bg-muted
                            hover:text-foreground
                        "
                    >
                        View more
                    </button>
                ) : (
                    <div className="flex h-8 items-center justify-center text-xs text-muted-foreground">
                        {totalCount > visibleCount ? "All notifications loaded" : "No more notifications"}
                    </div>
                )}
            </div>
        </div>
    );
}