import { useState } from "react";
import { Grip } from "lucide-react";
import { HeaderBtn } from "@/src/components/dashboard/btn";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/src/components/ui/popover";
import { appLinks } from "../constants/topbarMenus";

export function AppsMenu() {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger render={<HeaderBtn />} title="Woxb apps" aria-label="Woxb apps">
        <Grip aria-hidden="true" />
      </PopoverTrigger>
      <PopoverContent align="end" sideOffset={8} animation="fade-scale" className="apps-menu p-0">
        <PopoverTitle className="sr-only">Woxb apps</PopoverTitle>
        <nav aria-label="Woxb links">
          {appLinks.map(({ label, href, Icon }) => (
            <a
              key={href}
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setOpen(false)}
            >
              <Icon size={16} aria-hidden="true" />
              {label}
              <span className="sr-only"> (opens in a new tab)</span>
            </a>
          ))}
        </nav>
      </PopoverContent>
    </Popover>
  );
}
