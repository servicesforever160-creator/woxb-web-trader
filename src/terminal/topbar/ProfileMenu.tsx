import { CircleUserRound, LogOut } from "lucide-react";
import { Popover as BasePopover } from "@base-ui/react/popover";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/src/components/ui/popover";
import type { AccountDetail } from "./accountDetails";

type ProfileMenuProps = {
  details: AccountDetail[];
  onSettings: () => void;
};

export function ProfileMenu({ details, onSettings }: ProfileMenuProps) {
  const account = new Map(details.map(({ label, value }) => [label, value]));
  const number = account.get("Account number");
  const name = account.get("Masked name") ?? "WOXB Trader";
  const contact = account.get("Masked email") ??
    (number ? "#****" + (number.length > 4 ? number.slice(-4) : "") : "Web Trader");

  return (
    <Popover>
      <PopoverTrigger className="icon-button profile-trigger" aria-label="Profile" title="Profile">
        <CircleUserRound aria-hidden="true" />
      </PopoverTrigger>
      <PopoverContent align="end" sideOffset={10} animation="fade-scale" className="profile-menu p-0">
        <PopoverTitle className="sr-only">Profile</PopoverTitle>
        <BasePopover.Close className="profile-identity" onClick={onSettings} title="Settings">
          <CircleUserRound size={16} aria-hidden="true" />
          <span>
            <bdi>{name}</bdi>
            <span className="profile-contact" dir="ltr">{contact}</span>
          </span>
        </BasePopover.Close>
        <div className="profile-help">
          <details name="profile-action">
            <summary>Support</summary>
            <p>Contact WOXB support from your dashboard. For a trade issue, include the order number and instrument.</p>
          </details>
          <details name="profile-action">
            <summary>Suggest a feature</summary>
            <p>Share your idea with WOXB support. Tell us what you want to do and how it would help.</p>
          </details>
        </div>
        <details name="profile-action" className="profile-signout">
          <summary><LogOut size={16} aria-hidden="true" />Sign Out</summary>
          <p>You’re still signed in. Use your WOXB dashboard to sign out.</p>
        </details>
      </PopoverContent>
    </Popover>
  );
}
