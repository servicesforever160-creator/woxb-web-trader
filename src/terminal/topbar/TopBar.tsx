import "./TopBar.css";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Blend, CircleArrowDown, Grip, Moon, Plus, Sun } from "lucide-react";
import { Popover as BasePopover } from "@base-ui/react/popover";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/src/components/ui/popover";
import { PairSearchModal } from "./PairSearchModal";
import { InstrumentIcon } from "./InstrumentIcon";
import { Notifications } from "./Notifications";
import { ProfileMenu } from "./ProfileMenu";
import type { useTopbarInstruments } from "./useTopbarInstruments";
import type { Instrument } from "./instruments.data";
import type { AccountDetail } from "./accountDetails";
import type { Theme, ThemePreference } from "../hooks/useTheme";
import type { TerminalTab } from "../settings-bar/SettingsBar";
import AccountCard, { type BalancePrivacy } from "./AccountCard";

const themeOptions = [
  { value: "light", label: "Light", Icon: Sun },
  { value: "dark", label: "Dark", Icon: Moon },
  { value: "system", label: "System theme", Icon: Blend },
] as const;

type TopBarProps = ReturnType<typeof useTopbarInstruments> & {
  accountDetails: AccountDetail[];
  privacy: BalancePrivacy;
  onDownloadLog?: () => void;
  theme: Theme;
  themePreference: ThemePreference;
  onThemeChange: (preference: ThemePreference) => void;
  onShowTab: (tab: TerminalTab) => void;
};

export default function TopBar({
  accountDetails, privacy, onDownloadLog, instruments, availableInstruments, activeSymbol,
  setActiveSymbol, addInstrument, addedSymbols, theme, themePreference, onThemeChange, onShowTab,
}: TopBarProps) {
  const [isInstrumentModalOpen, setIsInstrumentModalOpen] = useState(false);
  const [depositOpen, setDepositOpen] = useState(false);
  const selected = useRef<HTMLButtonElement>(null);
  const active = availableInstruments.find((pair) => pair.symbol === activeSymbol);
  const tabs = active && !addedSymbols.includes(activeSymbol) ? [...instruments, active] : instruments;

  useEffect(() => {
    const tab = selected.current;
    if (!tab?.parentElement) return;
    const observer = new ResizeObserver(() => {
      tab.scrollIntoView({ block: "nearest", inline: "nearest" });
    });
    observer.observe(tab.parentElement);
    return () => observer.disconnect();
  }, [activeSymbol]);

  const addPair = (pair: Instrument) => {
    addInstrument(pair);
    setIsInstrumentModalOpen(false);
  };

  return (
    <header className="top-bar-panel">
      <div className="terminal-header">
        <Link className="terminal-logo" href="/" aria-label="WOXB home">
          <svg viewBox="0 0 42 22" width="41" height="22" aria-hidden="true">
            <path fill="currentColor" d="M0 2h8l5 10 5-10h6l5 10h-5l-3-5-6 13h-5zM31 2h10l-4 8h-9zM22 12h8l3 8h-8z" />
          </svg>
          <span>WOXB</span>
        </Link>
        <AccountCard
          details={accountDetails}
          privacy={privacy}
          onDownloadLog={onDownloadLog}
          onTopUp={() => setDepositOpen(true)}
        />
        <div className="topbar-actions">
          <Popover open={depositOpen} onOpenChange={setDepositOpen}>
            <PopoverTrigger className="deposit-button" aria-label="Deposit" title="Deposit">
              <CircleArrowDown size={16} aria-hidden="true" />
              <span>Deposit</span>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-64 p-4">
              <PopoverTitle>Deposit</PopoverTitle>
              <p className="mt-1 text-sm text-muted-foreground">Deposits are unavailable in Web Trader.</p>
            </PopoverContent>
          </Popover>
          <Popover>
            <PopoverTrigger className="icon-button theme-trigger" title="Display theme" aria-label="Display theme">
              {theme === "dark" ? <Moon /> : <Sun />}
            </PopoverTrigger>
            <PopoverContent align="end" sideOffset={6} animation="fade-scale" className="theme-picker p-0">
              <PopoverTitle className="theme-picker-title">Display theme</PopoverTitle>
              {themeOptions.map(({ value, label, Icon }) => (
                <BasePopover.Close
                  key={value}
                  className="theme-option"
                  aria-pressed={themePreference === value}
                  onClick={() => onThemeChange(value)}
                >
                  <Icon size={19} aria-hidden="true" />
                  {label}
                </BasePopover.Close>
              ))}
            </PopoverContent>
          </Popover>
          <Notifications />
          <button className="icon-button" title="Instruments" aria-label="Show instruments" onClick={() => onShowTab("market-watch")}><Grip /></button>
          <ProfileMenu details={accountDetails} onSettings={() => onShowTab("settings")} />
        </div>
      </div>
      <nav className="pairs-bar" aria-label="Instrument tabs">
        <div
          className="ticker-list"
          onWheel={(event) => {
            if (!event.deltaX && !event.ctrlKey && !event.shiftKey) {
              event.currentTarget.scrollLeft += event.deltaY;
            }
          }}
        >
          {tabs.map((ticker) => {
            const name = ticker.displaySymbol ?? ticker.symbol;
            const current = ticker.symbol === activeSymbol;
            return (
              <button key={ticker.symbol} ref={current ? selected : undefined}
                type="button" className="ticker-card" aria-pressed={current}
                aria-label={name} title={name + " · " + ticker.price}
                onClick={() => setActiveSymbol(ticker.symbol)}>
                <InstrumentIcon symbol={ticker.symbol} tab />
                <span>{name}</span>
              </button>
            );
          })}
        </div>
        <button type="button" className="icon-button add-instrument" aria-label="Add instrument" title="Add instrument"
          aria-haspopup="dialog" onClick={() => setIsInstrumentModalOpen(true)}><Plus size={16} strokeWidth={2.5} /></button>
      </nav>
      {isInstrumentModalOpen && <PairSearchModal onClose={() => setIsInstrumentModalOpen(false)} onAdd={addPair} addedSymbols={addedSymbols} instruments={availableInstruments} />}
    </header>
  );
}
