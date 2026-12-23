"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import type { Socket } from "socket.io-client";

import { Popover, PopoverContent, PopoverTrigger } from "../../ui/popover";
import { getSocket } from "@/src/services/socket/socket";

import { NotificationBellTrigger } from "./notification-bell-trigger";
import { NotificationTray } from "./notification-tray";
import { Notification, NotificationsResponse, UnreadCountResponse } from "@/src/types/notification";
import { NotificationsSkeleton } from "./notification-skeleton";
import { NotificationsEmptyState } from "./notification-empty-state";
import { NotificationsEarlierList } from "./notification-earlier-list";

export const NotificaitonsDropDown = ({ className, hideDetails = false }: { className?: string; hideDetails?: boolean } = {}) => {
    const socketRef = useRef<Socket | null>(null);

    const [notifications, setNotifications] = useState<Notification[]>([]);
    const [visibleCount, setVisibleCount] = useState(5);
    const [unreadCount, setUnreadCount] = useState(0);
    const [loading, setLoading] = useState(true);

    const notificationContainerRef = useRef<HTMLDivElement | null>(null);

    useEffect(() => {
        const accessToken = sessionStorage.getItem("accessToken");

        if (!accessToken) {
            setLoading(false);
            return;
        }

        const socket = window.socket?.connected ? window.socket : getSocket(accessToken);

        window.socket = socket;
        socketRef.current = socket;

        const getNotifications = () => {
            socket.emit(
                "notification:get-all",
                { page: 1, limit: 20 },
                (response: NotificationsResponse) => {
                    if (response?.status && response.data) {
                        setNotifications(
                            [...response.data.notifications].sort(
                                (a, b) =>
                                    new Date(b.created_at).getTime() -
                                    new Date(a.created_at).getTime(),
                            ),
                        );

                        setVisibleCount(5);
                    }

                    setLoading(false);
                },
            );
        };

        const getUnreadCount = () => {
            socket.emit("notification:unread-count", (response: UnreadCountResponse) => {
                if (response?.status && response.data) {
                    setUnreadCount(response.data.count);
                }
            });
        };

        const handleConnect = () => {
            console.log("Notification socket connected:", socket.id);
            getNotifications();
            getUnreadCount();
        };

        const handleNotificationRead = ({ id }: { id: string }) => {
            setNotifications((current) =>
                current.map((notification) =>
                    notification.id === id
                        ? {
                            ...notification,
                            is_read: true,
                            read_at: notification.read_at ?? new Date().toISOString(),
                        }
                        : notification,
                ),
            );

            setUnreadCount((current) => Math.max(0, current - 1));
        };

        const handleNewNotification = (notification: Notification) => {
            setNotifications((current) => [notification, ...current]);

            if (!notification.is_read) {
                setUnreadCount((current) => current + 1);
            }
        };

        socket.on("connect", handleConnect);
        socket.on("notification:read", handleNotificationRead);
        socket.on("notification:new", handleNewNotification);

        if (socket.connected) {
            getNotifications();
            getUnreadCount();
        }

        return () => {
            socket.off("connect", handleConnect);
            socket.off("notification:read", handleNotificationRead);
            socket.off("notification:new", handleNewNotification);
            socketRef.current = null;
        };
    }, []);

    const markNotificationAsRead = useCallback(
        (notificationId: string) => {
            const socket = socketRef.current;
            if (!socket) return;

            const notification = notifications.find((item) => item.id === notificationId);
            if (!notification || notification.is_read) return;

            socket.emit(
                "notification:read",
                { notificationId },
                (response: { status: boolean; message?: string }) => {
                    if (!response?.status) {
                        console.error(response?.message ?? "Failed to mark notification as read");
                    }
                },
            );
        },
        [notifications],
    );

    const handleReadAll = () => {
        const socket = socketRef.current;
        if (!socket || unreadCount === 0) return;

        socket.emit(
            "notification:read-all",
            (response: { status: boolean; message?: string; data?: { affected: number } }) => {
                if (!response?.status) {
                    console.error(response?.message ?? "Failed to mark notifications as read");
                    return;
                }

                setNotifications((current) =>
                    current.map((notification) => ({ ...notification, is_read: true })),
                );

                setUnreadCount(0);
            },
        );
    };

    const formatTime = (date: string) => {
        const notificationDate = new Date(date);
        const diff = Date.now() - notificationDate.getTime();
        const minutes = Math.floor(diff / 1000 / 60);

        if (minutes < 1) return "Just now";
        if (minutes < 60) return `${minutes}m ago`;

        const hours = Math.floor(minutes / 60);
        if (hours < 24) return `${hours}h ago`;

        const days = Math.floor(hours / 24);
        if (days === 1) return "Yesterday";
        if (days < 7) return `${days}d ago`;

        return notificationDate.toLocaleDateString();
    };

    useEffect(() => {
        const container = notificationContainerRef.current;
        if (hideDetails || !container) return;

        const observer = new IntersectionObserver(
            (entries) => {
                entries.forEach((entry) => {
                    if (!entry.isIntersecting) return;

                    const notificationId = entry.target.getAttribute("data-notification-id");
                    if (!notificationId) return;

                    markNotificationAsRead(notificationId);
                    observer.unobserve(entry.target);
                });
            },
            { root: container, threshold: 0.5 },
        );

        const elements = container.querySelectorAll("[data-notification-id]");

        elements.forEach((element) => {
            const isRead = element.getAttribute("data-is-read") === "true";
            if (!isRead) observer.observe(element);
        });

        return () => observer.disconnect();
    }, [hideDetails, notifications, visibleCount, markNotificationAsRead]);

    const unread = notifications.filter((notification) => !notification.is_read);
    const read = notifications.filter((notification) => notification.is_read);

    return (
        <motion.div
            whileHover={{ y: -1 }}
            whileTap={{ scale: 0.95 }}
            transition={{ type: "spring", stiffness: 380, damping: 24 }}
        >
            <Popover>
                <PopoverTrigger render={<NotificationBellTrigger unreadCount={hideDetails ? 0 : unreadCount} className={className} />} />

                <PopoverContent
                    align="end"
                    side="bottom"
                    sideOffset={8}
                    className="
                        w-[360px]
                        overflow-hidden
                        rounded-lg
                        border-border
                        bg-card
                        p-0
                        shadow-lg
                    "
                >
                    <div className="flex items-center justify-between px-4 py-3">
                        <div>
                            <h3 className="text-sm font-semibold text-foreground">Notifications</h3>

                            {!hideDetails && <p className="text-xs text-muted-foreground">
                                {unreadCount > 0
                                    ? `You have ${unreadCount} unread ${unreadCount === 1 ? "notification" : "notifications"}`
                                    : "You're all caught up"}
                            </p>}
                        </div>
                    </div>

                    <div ref={notificationContainerRef} className="max-h-[380px] overflow-y-auto [&::-webkit-scrollbar-thumb]:bg-muted-foreground/30! [&::-webkit-scrollbar-thumb:hover]:bg-muted-foreground/50!">
                        {loading ? (
                            <NotificationsSkeleton />
                        ) : notifications.length === 0 ? (
                            <NotificationsEmptyState />
                        ) : (
                            <>
                                <NotificationTray
                                    items={unread}
                                    onMarkAllRead={handleReadAll}
                                    onItemRead={markNotificationAsRead}
                                    formatTime={formatTime}
                                />

                                <NotificationsEarlierList
                                    items={read}
                                    visibleCount={visibleCount}
                                    totalCount={read.length}
                                    onLoadMore={() =>
                                        setVisibleCount((current) => Math.min(current + 5, read.length))
                                    }
                                    onItemRead={markNotificationAsRead}
                                    formatTime={formatTime}
                                />
                            </>
                        )}
                    </div>
                </PopoverContent>
            </Popover>
        </motion.div>
    );
};
