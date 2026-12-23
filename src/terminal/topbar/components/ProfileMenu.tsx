import { useEffect, useState } from "react";
import { Lightbulb, LifeBuoy, LogOut, Settings, UserRound } from "lucide-react";
import { HeaderBtn } from "@/src/components/dashboard/btn";
import { ProfileMenuHeader, ProfileMenuItem } from "@/src/components/dashboard/profile-menu";
import { Separator } from "@/src/components/ui/separator";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/src/components/ui/popover";
import Skeleton from "@/src/components/ui/skeleton";
import { getUserAllDetails } from "@/src/services/api/auth/me.api";
import type { AccountDetail } from "../types/account";

type ProfileMenuProps = {
  details: AccountDetail[];
  onSettings: () => void;
};

export function ProfileMenu({ details, onSettings }: ProfileMenuProps) {
  const [open, setOpen] = useState(false);
  const [profile, setProfile] = useState<{ name?: string; email?: string } | null>();

  useEffect(() => {
    const controller = new AbortController();

    async function loadProfile() {
      const result = await getUserAllDetails(controller.signal);
      if (controller.signal.aborted) return;

      setProfile(
        result.success
          ? {
              name: result.data.name?.trim() || undefined,
              email: result.data.email?.trim() || undefined,
            }
          : null,
      );
    }

    void loadProfile();
    return () => controller.abort();
  }, []);

  const loading = profile === undefined;
  const account = new Map(details.map(({ label, value }) => [label, value]));
  const profileName = profile?.name ?? account.get("Masked name");
  const initials = profileName
    ?.split(/\s+/)
    .map((part) => Array.from(part)[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
  const number = account.get("Account number");
  const name = profileName ?? `${process.env.NEXT_PUBLIC_APP_NAME} Trader`;
  const contact =
    profile?.email ??
    account.get("Masked email") ??
    (number ? "#****" + (number.length > 4 ? number.slice(-4) : "") : "Web Trader");

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={<HeaderBtn />}
        className="profile-trigger"
        aria-label="Profile"
        title="Profile"
      >
        {loading ? (
          <Skeleton className="size-4" rounded="rounded-full" />
        ) : initials ? (
          <span className="text-xs font-semibold" aria-hidden="true">
            {initials}
          </span>
        ) : (
          <UserRound aria-hidden="true" />
        )}
      </PopoverTrigger>
      <PopoverContent
        align="end"
        sideOffset={8}
        className="profile-menu rounded-xl border border-border bg-card p-0"
      >
        <PopoverTitle className="sr-only">Profile</PopoverTitle>
        {loading ? (
          <div className="flex items-center gap-3 px-4 py-3.5" role="status">
            <span className="sr-only">Loading profile</span>
            <Skeleton className="size-10 shrink-0" rounded="rounded-full" />
            <div className="grid gap-1">
              <Skeleton className="h-3 w-24" />
              <Skeleton className="h-3 w-36" />
            </div>
          </div>
        ) : (
          <ProfileMenuHeader displayName={name} email={contact} initials={initials || "W"} />
        )}
        <Separator />
        <div className="flex flex-col gap-0.5 p-2">
          <ProfileMenuItem
            icon={Settings}
            label="Settings"
            onClick={() => {
              setOpen(false);
              onSettings();
            }}
          />
          <ProfileMenuItem icon={LifeBuoy} label="Support">
            Contact {process.env.NEXT_PUBLIC_APP_NAME} support from your dashboard. For a trade issue,
            include the order number and instrument.
          </ProfileMenuItem>
          <ProfileMenuItem icon={Lightbulb} label="Suggest a feature">
            Share your idea with {process.env.NEXT_PUBLIC_APP_NAME} support. Tell us what you want to do
            and how it would help.
          </ProfileMenuItem>
          <Separator className="my-1" />
          <ProfileMenuItem icon={LogOut} label="Sign Out" variant="destructive">
            You’re still signed in. Use your {process.env.NEXT_PUBLIC_APP_NAME} dashboard to sign out.
          </ProfileMenuItem>
        </div>
      </PopoverContent>
    </Popover>
  );
}
