import { Blend, Globe, LayoutDashboard, Moon, Sun, UsersRound } from "lucide-react";

export const themeOptions = [
  { value: "light", label: "Pearl", Icon: Sun },
  { value: "dark", label: "Dark", Icon: Moon },
  { value: "system", label: "System theme", Icon: Blend },
] as const;

export const appLinks = [
  {
    label: "Personal Area",
    href: process.env.NEXT_PUBLIC_CLIENT_FRONTEND_URL + "/dashboard",
    Icon: LayoutDashboard,
  },
  { label: "Public website", href: process.env.NEXT_PUBLIC_LANDING_PAGE_URL, Icon: Globe },
  {
    label: "Partnership",
    href: process.env.NEXT_PUBLIC_CLIENT_FRONTEND_URL + "/become-an-IB",
    Icon: UsersRound,
  },
];
