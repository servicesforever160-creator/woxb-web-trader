export function NotificationsSkeleton() {
    return (
        <div className="space-y-3 p-3" aria-label="Loading notifications">
            {Array.from({ length: 4 }).map((_, index) => (
                <div key={index} className="flex gap-3">
                    <div className="size-8 shrink-0 animate-pulse rounded-lg bg-muted" />

                    <div className="min-w-0 flex-1 space-y-2">
                        <div className="h-3 w-32 animate-pulse rounded-lg bg-muted" />
                        <div className="h-2.5 w-full animate-pulse rounded-lg bg-muted" />
                        <div className="h-2.5 w-20 animate-pulse rounded-lg bg-muted" />
                    </div>
                </div>
            ))}
        </div>
    );
}