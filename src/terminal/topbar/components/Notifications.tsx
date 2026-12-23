import { Bell, CheckCheck, Inbox } from "lucide-react";
import { HeaderBtn } from "@/src/components/dashboard/btn";
import { Button } from "@/src/components/ui/button";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/src/components/ui/popover";

export function Notifications() {
  return (
    <Popover>
      <PopoverTrigger render={<HeaderBtn />} title="Notifications" aria-label="Notifications">
        <Bell aria-hidden="true" />
      </PopoverTrigger>
      <PopoverContent
        align="end"
        sideOffset={8}
        animation="fade-scale"
        className="w-96 max-w-[calc(100vw-1rem)] gap-0 overflow-hidden rounded-xl border border-border bg-card p-0 text-foreground/80"
      >
        <div className="flex items-center justify-between gap-3 border-b border-border/60 p-4">
          <PopoverTitle className="text-sm font-semibold text-foreground/90">Notifications</PopoverTitle>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled
            aria-label="Mark all notifications as read"
          >
            <span className="inline-flex items-center gap-1.5">
              <CheckCheck className="size-4" aria-hidden="true" />
              Read all
            </span>
          </Button>
        </div>
        <div className="max-h-[min(60dvh,420px)] overflow-y-auto p-8 text-center text-sm text-muted-foreground">
          <Inbox className="mx-auto mb-2 size-7" aria-hidden="true" />
          <p>No notifications yet.</p>
        </div>
      </PopoverContent>
    </Popover>
  );
}
