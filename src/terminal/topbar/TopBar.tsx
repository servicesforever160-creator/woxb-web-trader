import "./TopBar.css";
import { Poppins } from "next/font/google";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Blend, CircleArrowDown, Grip, Moon, Plus, Sun, X } from "lucide-react";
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

const brandFont = Poppins({ subsets: ["latin"], weight: ["500", "600"] });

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
  setActiveSymbol, closeInstrument, addedSymbols, theme, themePreference, onThemeChange, onShowTab,
}: TopBarProps) {
  const [isInstrumentModalOpen, setIsInstrumentModalOpen] = useState(false);
  const [depositOpen, setDepositOpen] = useState(false);
  const selected = useRef<HTMLDivElement>(null);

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
    setActiveSymbol(pair.symbol);
    setIsInstrumentModalOpen(false);
  };

  return (
    <header className="top-bar-panel">
      <div className="terminal-header">
        <Link className={`terminal-logo ${brandFont.className}`} href="/" aria-label="Woxb home">
          <Image src={`/assets/logos-${theme}/woxb-mark.png`} alt="" width={62} height={62} loading="eager" />
          <span className="terminal-brand">
            Woxb
            <span>Trading Platform</span>
          </span>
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
          {instruments.map((ticker) => {
            const name = ticker.displaySymbol ?? ticker.symbol;
            const current = ticker.symbol === activeSymbol;
            return (
              <div key={ticker.symbol} ref={current ? selected : undefined} className="ticker-tab">
                <button type="button" className="ticker-card" aria-pressed={current}
                  aria-label={name} title={name + " · " + ticker.price}
                  onClick={() => setActiveSymbol(ticker.symbol)}>
                  <InstrumentIcon symbol={ticker.symbol} tab />
                  <span>{name}</span>
                </button>
                <button type="button" className="ticker-close" aria-label={`Close ${name} tab`}
                  title={`Close ${name} tab`} onClick={() => closeInstrument(ticker.symbol)}>
                  <X size={12} strokeWidth={2.25} aria-hidden="true" />
                </button>
              </div>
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
