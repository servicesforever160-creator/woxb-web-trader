import { useState } from "react";
import { Lightbulb, LifeBuoy, LogOut, Settings, UserRound } from "lucide-react";
import { HeaderBtn } from "@/src/components/dashboard/btn";
import { ProfileMenuHeader, ProfileMenuItem } from "@/src/components/dashboard/profile-menu";
import { Separator } from "@/src/components/ui/separator";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/src/components/ui/popover";
import type { AccountDetail } from "./accountDetails";

type ProfileMenuProps = {
  details: AccountDetail[];
  onSettings: () => void;
};

export function ProfileMenu({ details, onSettings }: ProfileMenuProps) {
  const [open, setOpen] = useState(false);
  const account = new Map(details.map(({ label, value }) => [label, value]));
  const initials = account.get("Masked name")?.split(" ").map(part => part[0]).join("").slice(0, 2).toUpperCase();
  const number = account.get("Account number");
  const name = account.get("Masked name") ?? "WOXB Trader";
  const contact = account.get("Masked email") ??
    (number ? "#****" + (number.length > 4 ? number.slice(-4) : "") : "Web Trader");

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger render={<HeaderBtn />} className="profile-trigger" aria-label="Profile" title="Profile">
        {initials ? <span className="text-xs font-semibold" aria-hidden="true">{initials}</span> : <UserRound aria-hidden="true" />}
      </PopoverTrigger>
      <PopoverContent align="end" sideOffset={8} animation="fade-scale" className="profile-menu rounded-xl border border-border bg-card p-0">
        <PopoverTitle className="sr-only">Profile</PopoverTitle>
        <ProfileMenuHeader displayName={name} email={contact} initials={initials || "W"} />
        <Separator />
        <div className="flex flex-col gap-0.5 p-2">
          <ProfileMenuItem icon={Settings} label="Settings" onClick={() => { setOpen(false); onSettings(); }} />
          <ProfileMenuItem icon={LifeBuoy} label="Support">
            Contact WOXB support from your dashboard. For a trade issue, include the order number and instrument.
          </ProfileMenuItem>
          <ProfileMenuItem icon={Lightbulb} label="Suggest a feature">
            Share your idea with WOXB support. Tell us what you want to do and how it would help.
          </ProfileMenuItem>
          <Separator className="my-1" />
          <ProfileMenuItem icon={LogOut} label="Sign Out" variant="destructive">
            You’re still signed in. Use your WOXB dashboard to sign out.
          </ProfileMenuItem>
        </div>
      </PopoverContent>
    </Popover>
  );
}
