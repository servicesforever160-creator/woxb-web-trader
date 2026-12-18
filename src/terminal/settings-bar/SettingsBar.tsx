import { AlarmClock, Braces, BriefcaseBusiness, Calendar, ChartCandlestick, List, Settings, SlidersHorizontal, Star } from "lucide-react";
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
    <button key={label} type="button" className="flex w-full items-center gap-3 rounded px-3 py-2 text-sm hover:bg-muted focus-visible:bg-muted"
      onClick={run}><Icon size={16} aria-hidden />{label}</button>
  ));
}

export default function SettingsBar({ activeTab, onTabChange }: SettingsBarProps) {
  function tabButton(tab: TerminalTab, label: string, Icon: typeof List) {
    return (
      <button className="settings-nav-icon" type="button" aria-label={label}
        aria-pressed={activeTab === tab} title={label} onClick={() => onTabChange(tab)}>
        <Icon size={15} strokeWidth={2.2} aria-hidden />
      </button>
    );
  }

  return (
    <nav className="settings-bar-panel" aria-label="Terminal tools">
      {tabButton("market-watch", "Instruments", List)}
      {tabButton("calendar", "Calendar", Calendar)}
      {tabButton("alarm", "Alarm", AlarmClock)}
      {tabButton("scripts", "Custom indicators", Braces)}
      {tabButton("settings", "Settings", Settings)}
    </nav>
  );
}
