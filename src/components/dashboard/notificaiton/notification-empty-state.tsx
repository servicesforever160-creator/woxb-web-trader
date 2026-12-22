import { Bell } from "lucide-react";

export function NotificationsEmptyState() {
    return (
        <div className="flex min-h-[180px] flex-col items-center justify-center px-4 text-center">
            <Bell className="mb-3 size-6 text-muted-foreground/50" />

            <p className="text-sm font-medium text-foreground">No notifications</p>

            <p className="mt-1 text-xs text-muted-foreground">You're all caught up.</p>
        </div>
    );
}