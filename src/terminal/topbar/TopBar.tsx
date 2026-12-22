import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/src/components/ui/tooltip";
import { Button } from "@/src/components/ui/button";
import { Spinner } from "@/src/components/ui/spinner";
import "./TopBar.css";
import type { DayPreview } from "../market-watch/quotePreview";
import type { MarketQuotes } from "@/src/types/market";
import { Button as ClientButton } from "@/src/components/ui/client-button";
import { HeaderBtn } from "@/src/components/dashboard/btn";
import { Separator } from "@/src/components/ui/separator";
import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowDownToLine, ArrowRight, Blend, Gem, Globe, Grip, LayoutDashboard, Moon, Plus, Sun, UsersRound, X } from "lucide-react";
import { Popover, PopoverClose, PopoverContent, PopoverTitle, PopoverTrigger } from "@/src/components/ui/popover";
import { PairSearchModal } from "./PairSearchModal";
import { InstrumentIcon } from "./InstrumentIcon";
import { NotificaitonsDropDown } from "@/src/components/dashboard/notificaiton/notification";
import { ProfileMenu } from "./ProfileMenu";
import type { useTopbarInstruments } from "./useTopbarInstruments";
import type { Instrument } from "./instruments.data";
import type { AccountDetail } from "./accountDetails";
import type { Theme, ThemePreference } from "../hooks/useTheme";
import type { TerminalTab } from "../settings-bar/SettingsBar";
import AccountCard, { type BalancePrivacy } from "./AccountCard";

const themeOptions = [
  { value: "light", label: "Pearl", Icon: Sun },
  { value: "dark", label: "Midnight", Icon: Moon },
  { value: "gold", label: "Gold", Icon: Gem },
  { value: "system", label: "System theme", Icon: Blend },
] as const;

const appLinks = [
  { label: "Personal Area", href: "https://my.woxb.com/dashboard", Icon: LayoutDashboard },
  { label: "Public website", href: "https://woxb.com/", Icon: Globe },
  { label: "Partnership", href: "https://my.woxb.com/become-an-IB", Icon: UsersRound },
];

function AppsMenu() {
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
            <a key={href} href={href} target="_blank" rel="noopener noreferrer" onClick={() => setOpen(false)}>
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

type TopBarProps = ReturnType<typeof useTopbarInstruments> & {
  accountId?: string;
  accountDetails: AccountDetail[];
  privacy: BalancePrivacy;
  previews: Record<string, DayPreview>;
  quotes: MarketQuotes;
  floating?: string;
  onDownloadLog?: () => void;
  theme: Theme;
  themePreference: ThemePreference;
  onThemeChange: (preference: ThemePreference) => void;
  onShowTab: (tab: TerminalTab) => void;
  marketLoading: boolean;
};

export default function TopBar({
  accountId, accountDetails, privacy, previews, quotes, floating, onDownloadLog, instruments, availableInstruments, activeSymbol,
  setActiveSymbol, closeInstrument, addedSymbols, theme, themePreference, onThemeChange, onShowTab,
  isInstrumentModalOpen, setIsInstrumentModalOpen,
  shortcutsLoading, shortcutsError, retryShortcuts, canEditShortcuts, savingShortcuts, marketLoading,
}: TopBarProps) {
  const [depositOpen, setDepositOpen] = useState(false);
  const today = new Date().toISOString().slice(0, 10);
  const hasActivePrice = quotes[activeSymbol]?.bid !== undefined;
  const selected = useRef<HTMLDivElement>(null);
  const loadingPairs = shortcutsLoading || marketLoading;

  useEffect(() => {
    const tab = selected.current;
    if (!tab?.parentElement) return;
    const observer = new ResizeObserver(() => {
      tab.scrollIntoView({ block: "nearest", inline: "nearest" });
    });
    // The first bid expands the selected tab on narrow screens.
    observer.observe(tab.parentElement);
    return () => observer.disconnect();
  }, [activeSymbol, hasActivePrice]);

  const addPair = async (pair: Instrument) => {
    if (await setActiveSymbol(pair.symbol)) setIsInstrumentModalOpen(false);
  };

  return (
    <header className="top-bar-panel">
      <div className="terminal-header">
        <Link className="terminal-logo" href="/" aria-label="Woxb home">
          <Image src={`/assets/logos-${theme}/woxb-mark.png`} alt="" width={62} height={62} loading="eager" />
          <span className="terminal-brand">{process.env.NEXT_PUBLIC_APP_NAME}</span>
        </Link>
        <AccountCard
          accountId={accountId}
          details={accountDetails}
          floating={floating}
          privacy={privacy}
          onDownloadLog={onDownloadLog}
          onTopUp={() => setDepositOpen(true)}
        />
        <div className="topbar-actions" role="group" aria-label="Header utilities">
          <Popover open={depositOpen} onOpenChange={setDepositOpen}>
            <PopoverTrigger
              render={<ClientButton type="button" className="px-3 max-[711px]:size-[var(--header-control)] max-[711px]:min-h-0 max-[711px]:p-0" />}
              aria-label="Deposit"
              title="Deposit"
            >
              <ArrowDownToLine className="min-[711px]:hidden" aria-hidden="true" />
              <span className="max-[711px]:hidden">Deposit</span>
              <ArrowRight className="ml-1.5 size-3.5 max-[711px]:hidden" aria-hidden="true" />
            </PopoverTrigger>
            <PopoverContent align="end" className="w-64 p-4">
              <PopoverTitle>Deposit</PopoverTitle>
              <p className="mt-1 text-sm text-muted-foreground">Deposits are unavailable in Web Trader.</p>
            </PopoverContent>
          </Popover>
          <Separator orientation="vertical" className="topbar-divider" aria-hidden="true" />
          <NotificaitonsDropDown  className="size-9 rounded-xl border-border/80 bg-card p-0 hover:border-primary/30 hover:bg-primary/[0.06] hover:shadow-none dark:border-border/80 dark:bg-card [&>svg]:size-4"  />
          <Popover>
            <PopoverTrigger render={<HeaderBtn />} title="Display theme" aria-label="Display theme">
              {theme === "dark" ? <Moon /> : <Sun />}
            </PopoverTrigger>
            <PopoverContent align="end" sideOffset={6} animation="fade-scale" className="theme-picker p-0">
              <PopoverTitle className="theme-picker-title">Display theme</PopoverTitle>
              {themeOptions.map(({ value, label, Icon }) => (
                <PopoverClose
                  key={value}
                  className="theme-option"
                  aria-pressed={themePreference === value}
                  onClick={() => onThemeChange(value)}
                >
                  <Icon size={19} aria-hidden="true" />
                  {label}
                </PopoverClose>
              ))}
            </PopoverContent>
          </Popover>
          <AppsMenu />
          <ProfileMenu details={accountDetails} onSettings={() => onShowTab("settings")} />
        </div>
      </div>
      <nav className="pairs-bar" aria-label="Instrument tabs">
        {loadingPairs && !shortcutsError && (
          <Spinner className="mx-2 shrink-0 text-muted-foreground" aria-label="Loading instrument shortcuts" />
        )}
        {shortcutsError && (
          <div className="flex min-w-0 items-center gap-2 text-xs">
            <span className="truncate" role="alert">{shortcutsError}</span>
            <Button variant="outline" size="sm" type="button" onClick={retryShortcuts}>Retry</Button>
          </div>
        )}
        <TooltipProvider delay={300}>
          <div
            className="ticker-list"
            onWheel={(event) => {
              if (!event.deltaX && !event.ctrlKey && !event.shiftKey) {
                event.currentTarget.scrollLeft += event.deltaY;
              }
            }}
          >
            {instruments.map(ticker => {
              const name = ticker.displaySymbol ?? ticker.symbol;
              const preview = previews[ticker.symbol];
              const bid = quotes[ticker.symbol]?.bid?.price;
              const price = bid !== undefined ? ticker.price : undefined;
              const change = preview?.day === today && bid !== undefined ? (bid / preview.open - 1) * 100 : undefined;
              const current = ticker.symbol === activeSymbol;
              return (
                <div key={ticker.symbol} ref={current ? selected : undefined} className="ticker-tab">
                  <Tooltip>
                    <TooltipTrigger
                      render={<Button variant="unstyled" type="button" />}
                      className="ticker-card"
                      aria-pressed={current}
                      aria-label={name}
                      onClick={() => void setActiveSymbol(ticker.symbol)}
                    >
                      <InstrumentIcon symbol={ticker.symbol} tab />
                      <span className="ticker-label">{name}</span>
                      {current && price && <small className="ticker-mobile-price">{price}</small>}
                    </TooltipTrigger>
                    <TooltipContent side="bottom" className="tabular-nums">
                      {price ? `Bid ${price}` : "Bid unavailable"}
                      {change !== undefined && ` \u00b7 ${change > 0 ? "+" : ""}${change.toFixed(2)}% since 00:00 UTC`}
                    </TooltipContent>
                  </Tooltip>
                  <Button variant="unstyled" type="button" className="ticker-close" aria-label={`Close ${name} tab`}
                    title={`Close ${name} tab`} disabled={savingShortcuts} onClick={() => closeInstrument(ticker.symbol)}>
                    <X size={13} aria-hidden="true" />
                  </Button>
                </div>
              );
            })}
          </div>
        </TooltipProvider>
        <Button variant="outline" size="icon-sm" type="button" className="add-instrument" aria-label="Add instrument" title="Add instrument"
          aria-haspopup="dialog" disabled={loadingPairs || !canEditShortcuts} onClick={() => setIsInstrumentModalOpen(true)}>
          <Plus aria-hidden="true" />
        </Button>
      </nav>
      {isInstrumentModalOpen && (
        <PairSearchModal
          onClose={() => setIsInstrumentModalOpen(false)}
          onAdd={(pair) => void addPair(pair)}
          addedSymbols={addedSymbols}
          instruments={availableInstruments}
          disabled={loadingPairs || !canEditShortcuts}
        />
      )}
    </header>
  );
}
