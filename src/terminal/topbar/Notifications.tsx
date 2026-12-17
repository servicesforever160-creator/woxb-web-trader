import { Bell, CheckCheck, Inbox } from "lucide-react";
import { Button } from "@/src/components/ui/button";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/src/components/ui/popover";

export function Notifications() {
  return (
    <Popover>
      <PopoverTrigger className="icon-button notifications-trigger" title="Notifications" aria-label="Notifications">
        <Bell aria-hidden="true" />
      </PopoverTrigger>
      <PopoverContent align="end" sideOffset={10} animation="fade-scale" className="notifications-panel p-0">
        <div className="notifications-header">
          <PopoverTitle>Notifications</PopoverTitle>
          <Button variant="unstyled" className="notifications-read" disabled>
            <CheckCheck size={22} aria-hidden="true" />
            Mark as read
          </Button>
        </div>
        <div className="notifications-empty">
          <Inbox size={42} aria-hidden="true" />
          <strong>No new notifications</strong>
          <p>WOXB updates will appear here.</p>
        </div>
      </PopoverContent>
    </Popover>
  );
}
