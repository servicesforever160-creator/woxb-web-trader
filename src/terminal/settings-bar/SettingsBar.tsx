import { Button } from "@/src/components/ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/src/components/ui/tooltip";
import { AlarmClock, BriefcaseBusiness, CalendarDays, ChartCandlestick, ChartNoAxesCombined, Settings, SlidersHorizontal, SquareCode, Star, type LucideIcon } from "lucide-react";
import "./SettingsBar.css";

export type TerminalTab = "market-watch" | "calendar" | "alarm" | "scripts" | "settings";

type SettingsBarProps = {
  activeTab: TerminalTab | null;
  onTabChange: (tab: TerminalTab) => void;
};

type ShortcutsProps = {
  onFavorites: () => void;
  onToggleOrder: () => void;
  onTogglePortfolio: () => void;
  orderHidden: boolean;
  onToggleTheme: () => void;
};

export function TerminalShortcuts({ onFavorites, onToggleOrder, onTogglePortfolio, orderHidden, onToggleTheme }: ShortcutsProps) {
  const shortcuts = [
    { label: orderHidden ? "Show order panel" : "Hide order panel", icon: ChartCandlestick, run: onToggleOrder },
    { label: "Toggle positions", icon: BriefcaseBusiness, run: onTogglePortfolio },
    { label: "Favorites", icon: Star, run: onFavorites },
    { label: "Switch color theme", icon: SlidersHorizontal, run: onToggleTheme },
  ];
  return shortcuts.map(({ label, icon: Icon, run }) => (
    <Button variant="ghost" size="sm" key={label} type="button" className="justify-start flex w-full items-center gap-3 rounded px-3 py-2 text-sm hover:bg-muted focus-visible:bg-muted"
      onClick={run}><Icon size={18} aria-hidden />{label}</Button>
  ));
}

export default function SettingsBar({ activeTab, onTabChange }: SettingsBarProps) {
  function tabButton(tab: TerminalTab, label: string, Icon: LucideIcon) {
    return (
      <Tooltip>
        <TooltipTrigger
          render={<Button variant="unstyled" size="icon-sm" type="button" />}
          className="settings-nav-icon [&_svg]:size-[18px]"
          aria-label={label}
          aria-pressed={activeTab === tab}
          onClick={() => onTabChange(tab)}
        >
          <Icon size={18} strokeWidth={1.9} aria-hidden />
        </TooltipTrigger>
        <TooltipContent side="right" sideOffset={9}>{label}</TooltipContent>
      </Tooltip>
    );
  }

  return (
    <nav className="settings-bar-panel" aria-label="Terminal tools">
      <TooltipProvider delay={300}>
        {tabButton("market-watch", "Instruments", ChartNoAxesCombined)}
        {tabButton("calendar", "Calendar", CalendarDays)}
        {tabButton("alarm", "Alarm", AlarmClock)}
        {tabButton("scripts", "Custom indicators", SquareCode)}
        {tabButton("settings", "Settings", Settings)}
      </TooltipProvider>
    </nav>
  );
}
