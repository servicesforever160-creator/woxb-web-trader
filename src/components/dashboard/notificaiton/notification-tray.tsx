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
            className="mx-2 mb-2 mt-2 overflow-hidden rounded-lg border border-primary/30 bg-primary/10"
        >
            <div className="flex items-center gap-2 px-3 pb-1 pt-2.5">
                <span className="relative flex size-1.5 rounded-full bg-primary">
                    <span className="absolute inset-0 animate-ping rounded-full bg-primary opacity-75" />
                </span>

                <span className="text-xs font-medium text-primary">
                    {items.length} new
                </span>

                <button
                    type="button"
                    onClick={onMarkAllRead}
                    className="
                        ml-auto
                        rounded-lg
                        border
                        border-primary/30
                        bg-card
                        px-2.5
                        py-1
                        text-xs
                        font-medium
                        text-foreground
                        transition-colors
                        hover:bg-primary/10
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
                        className="px-1"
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