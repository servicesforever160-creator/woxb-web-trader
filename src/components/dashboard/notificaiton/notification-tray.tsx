"use client";

import { AnimatePresence, motion } from "motion/react";
import { NotificationItem } from "./notification-item";
import { Notification } from "@/src/types/notification";

export function NotificationTray({
    items,
    onMarkAllRead,
    onItemRead,
    formatTime,
}: {
    items: Notification[];
    onMarkAllRead: () => void;
    onItemRead: (id: string) => void;
    formatTime: (date: string) => string;
}) {
    if (items.length === 0) return null;

    return (
        <motion.div
            layout
            className="overflow-hidden border-y border-foreground/10"
        >
            <div className="flex items-center justify-between bg-background-muted px-4 py-2">
                <span className="text-xs font-medium text-muted-foreground">
                    {items.length} new
                </span>

                <button
                    type="button"
                    onClick={onMarkAllRead}
                    className="
                        rounded-lg
                        border
                        border-foreground/10
                        bg-card
                        px-2.5
                        py-1
                        text-xs
                        font-medium
                        text-foreground
                        transition-colors
                        hover:bg-muted
                    "
                >
                    Mark all read
                </button>
            </div>

            <AnimatePresence initial={false}>
                {items.map((notification) => (
                    <motion.div
                        key={notification.id}
                        layout
                        initial={{ opacity: 0, y: -8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, height: 0, marginTop: 0 }}
                        transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
                        className="border-t border-foreground/[0.07] px-1"
                    >
                        <NotificationItem
                            notification={notification}
                            unread
                            onRead={onItemRead}
                            formatTime={formatTime}
                        />
                    </motion.div>
                ))}
            </AnimatePresence>
        </motion.div>
    );
}
