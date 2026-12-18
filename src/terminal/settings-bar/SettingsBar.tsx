import { AlarmClock, BriefcaseBusiness, Calendar, ChartCandlestick, List, Settings, SlidersHorizontal, Star } from "lucide-react";
import "./SettingsBar.css";

export type TerminalTab = "market-watch" | "calendar" | "alarm" | "settings";

type SettingsBarProps = {
  activeTab: TerminalTab | null;
  onTabChange: (tab: TerminalTab) => void;
  onFavorites: () => void;
  onToggleOrder: () => void;
  onTogglePortfolio: () => void;
  orderHidden: boolean;
  onToggleTheme: () => void;
};

export default function SettingsBar({ activeTab, onTabChange, onFavorites, onToggleOrder, onTogglePortfolio, orderHidden, onToggleTheme }: SettingsBarProps) {
  const tools = [
    { label: "Instruments", icon: List, run: () => onTabChange("market-watch"), active: activeTab === "market-watch" },
    { label: "Calendar", icon: Calendar, run: () => onTabChange("calendar"), active: activeTab === "calendar" },
    { label: "Toggle order panel", icon: ChartCandlestick, run: onToggleOrder, active: !orderHidden },
    { label: "Toggle positions", icon: BriefcaseBusiness, run: onTogglePortfolio },
    { label: "Favorites", icon: Star, run: onFavorites },
    { label: "Switch color theme", icon: SlidersHorizontal, run: onToggleTheme },
    { label: "Alarm", icon: AlarmClock, run: () => onTabChange("alarm"), active: activeTab === "alarm" },
    { label: "Settings", icon: Settings, run: () => onTabChange("settings"), active: activeTab === "settings" },
  ];
  return (
    <nav className="settings-bar-panel" aria-label="Terminal tools">
      {tools.map(({ label, icon: Icon, run, active }) => (
        <button key={label} className="settings-nav-icon" type="button"
          aria-label={label} aria-pressed={active} title={label} onClick={run}>
          <Icon size={19} strokeWidth={1.6} aria-hidden="true" />
        </button>
      ))}
    </nav>
  );
}
