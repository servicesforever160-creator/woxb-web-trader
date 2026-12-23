import "../css/AccountCard.css";
import {
  Activity,
  ChartPie,
  Check,
  ChevronDown,
  ChevronRight,
  CircleHelp,
  ExternalLink,
  EyeClosed,
  Wallet,
} from "lucide-react";
import { Spinner } from "@/src/components/ui/spinner";
import { FloatingProfit, ProfitTrace } from "./AccountPulse";
import { useProfitSamples } from "../hooks/useProfitSamples";
import { useId, useState } from "react";
import {
  Popover,
  PopoverClose,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "@/src/components/ui/popover";
import { Button } from "@/src/components/ui/button";
import { Badge } from "@/src/components/ui/badge";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/src/components/ui/tooltip";
import { Switch } from "@/src/components/ui/switch";
import HiddenAmount from "../../HiddenAmount";
import type { AccountDetail } from "../types/account";
import { formatAmount } from "../utils/accountDetails";
import { useAccountSwitcher } from "../hooks/useAccountSwitcher";
import { ACCOUNT_METRICS } from "../constants/accountMetrics";
import type { BalancePrivacy } from "../hooks/useBalancePrivacy";

function MetricHelp({ label, help }: { label: string; help: string }) {
  const [open, setOpen] = useState(false);
  return (
    <Tooltip open={open} onOpenChange={setOpen}>
      <TooltipTrigger
        render={<Button type="button" variant="unstyled" />}
        className="account-metric-help"
        aria-label={"About " + label}
        closeOnClick={false}
        onClick={() => setOpen(true)}
        onBlur={() => setOpen(false)}
      >
        <CircleHelp size={14} aria-hidden="true" />
      </TooltipTrigger>
      <TooltipContent role="tooltip" align="end" className="max-w-56">
        {help}
      </TooltipContent>
    </Tooltip>
  );
}

type AccountCardProps = {
  accountId?: string;
  details: AccountDetail[];
  floating?: string;
  privacy: BalancePrivacy;
  depositHref: string;
  onDownloadLog?: () => void;
};

export default function AccountCard({
  accountId,
  details,
  floating,
  privacy,
  onTopUp,
  onDownloadLog,
}: AccountCardProps) {
  const [panel, setPanel] = useState<"switch" | "balance" | null>(null);
  const switcher = useAccountSwitcher(panel === "switch", accountId);
  function toggleSwitcher(open: boolean) {
    if (switcher.switching) return;
    if (open) switcher.retry();
    setPanel(open ? "switch" : null);
  }
  const privacyLabel = useId();
  const { hideBalance, saving, storageError, changeBalanceVisibility } = privacy;
  const samples = useProfitSamples(hideBalance === false ? floating : undefined);
  if (!details.length) return null;

  const values = new Map(details.map(({ label, value }) => [label, value]));
  const name = values.get("Account") ?? "Trading account";
  const number = values.get("Account number");
  const identity = number ? `#${number}` : name;
  const mode = values.get("Mode");
  const amountsHidden = hideBalance !== false;

  const balance = values.get("Balance") ?? "—";
  const equity = values.get("Equity") ?? "—";
  const currency = values.get("Currency");
  const badge = mode && (
    <Badge variant="secondary" className="account-card-mode" data-demo={mode.toLowerCase() === "demo"}>
      {mode.toLowerCase()}
    </Badge>
  );

  return (
    <div className="topbar-account">
      <Popover open={panel === "balance"} onOpenChange={(open) => setPanel(open ? "balance" : null)}>
        <PopoverTrigger
          className="account-card-summary"
          title="Account details"
          aria-label={`Trading account details, ${identity}${amountsHidden ? ", balance hidden" : ""}`}
        >
          <span className="account-stat woxb-metric-value">
            <Wallet className="account-wallet" size={18} aria-hidden="true" />
            <small className="woxb-metric-label">Balance</small>
            {amountsHidden ? <HiddenAmount wide /> : <strong title={balance}>{balance}</strong>}
          </span>
          <span className="account-stat woxb-metric-value">
            <ChartPie className="account-equity" size={18} aria-hidden="true" />
            <small className="woxb-metric-label">Equity</small>
            {amountsHidden ? <HiddenAmount wide /> : <strong title={equity}>{equity}</strong>}
          </span>
          <span className="account-stat woxb-metric-value">
            <Activity className="account-activity" size={18} aria-hidden="true" />
            <small className="woxb-metric-label">Floating P/L</small>
            {amountsHidden ? (
              <HiddenAmount wide />
            ) : samples.length ? (
              <FloatingProfit value={floating} currency={currency} />
            ) : (
              <strong>—</strong>
            )}
          </span>
          {!amountsHidden && samples.length > 1 && <ProfitTrace samples={samples} />}
          {amountsHidden && <EyeClosed size={15} aria-hidden="true" />}
        </PopoverTrigger>
        <PopoverContent
          align="center"
          sideOffset={6}
          animation="material"
          className="account-card-popover p-0"
          initialFocus={false}
        >
          <PopoverTitle className="sr-only">Account details for {identity}</PopoverTitle>
          {!amountsHidden && samples.length > 0 && (
            <div className="account-profit-history">
              Floating P/L <FloatingProfit value={floating} currency={currency} />
              <ProfitTrace samples={samples} />
            </div>
          )}
          <TooltipProvider delay={150}>
            <dl className="account-card-metrics">
              {ACCOUNT_METRICS.map(({ key, label, help }) => (
                <div key={key} className="account-card-metric">
                  <dt>{label}</dt>
                  <dd>
                    {amountsHidden ? (
                      <HiddenAmount />
                    ) : (
                      (values.get(key) ?? <span aria-label="Unavailable">—</span>)
                    )}
                  </dd>
                  <dd>
                    <MetricHelp label={label} help={help} />
                  </dd>
                </div>
              ))}
            </dl>
          </TooltipProvider>
          <div className="account-card-funding">
            <Button
              nativeButton={false}
              render={<a href={depositHref} target="_blank" rel="noopener noreferrer" />}
              className="w-full"
              title="Deposit in your dashboard (opens in a new tab)"
              onClick={() => setPanel(null)}
            >
              Top Up
            </Button>
          </div>
          <div className="account-card-privacy">
            <div className="account-card-privacy-control">
              <span id={privacyLabel}>Hide balance</span>
              <Switch
                aria-labelledby={privacyLabel}
                checked={amountsHidden}
                disabled={hideBalance === undefined || saving}
                onCheckedChange={changeBalanceVisibility}
              />
            </div>
            {storageError && (
              <p className="account-card-storage-error" role="status">
                {storageError}
              </p>
            )}
            <Button
              type="button"
              variant="unstyled"
              className="account-card-action"
              title={
                onDownloadLog
                  ? "Open positions and trades closed this session"
                  : "Trading log unavailable"
              }
              onClick={onDownloadLog}
              disabled={!onDownloadLog}
            >
              Download Trading Log <ExternalLink size={14} aria-hidden="true" />
            </Button>
          </div>
          <Button
            type="button"
            variant="unstyled"
            className="account-card-action account-switch-action"
            onClick={() => toggleSwitcher(true)}
          >
            Switch account <ChevronRight size={16} aria-hidden="true" />
          </Button>
        </PopoverContent>
      </Popover>

      <Popover modal open={panel === "switch"} onOpenChange={toggleSwitcher}>
        <PopoverTrigger className="account-card-identity" aria-label={`Switch account, ${identity}`}>
          {badge}
          <span className="account-card-number">{identity}</span>
          <ChevronDown size={15} aria-hidden="true" />
        </PopoverTrigger>
        <PopoverContent align="end" sideOffset={6} className="account-switcher p-0">
          <PopoverTitle className="account-switcher-title">Switch account</PopoverTitle>
          <PopoverClose
            className="account-switcher-current"
            aria-current="true"
            disabled={!!switcher.switching}
          >
            <span className="account-switcher-label">
              {badge}
              <span>
                {identity} {values.get("Account type")}
              </span>
              <Check className="ml-auto" size={16} aria-hidden="true" />
            </span>
            <span className="account-switcher-balance">
              {amountsHidden ? (
                <HiddenAmount wide />
              ) : currency && balance.endsWith(" " + currency) ? (
                <>
                  {balance.slice(0, -currency.length)}
                  <span>{currency}</span>
                </>
              ) : (
                balance
              )}
            </span>
          </PopoverClose>
          {accountId && (
            <div className="account-switcher-list" aria-busy={!!switcher.switching}>
              {switcher.error ? (
                <div className="account-switcher-message" role="alert">
                  {switcher.error}
                  <Button type="button" size="sm" variant="outline" onClick={switcher.retry}>
                    Retry
                  </Button>
                </div>
              ) : !switcher.accounts ? (
                <div className="account-switcher-message" role="status">
                  <Spinner /> Loading accounts…
                </div>
              ) : switcher.accounts.length === 0 ? (
                <p className="account-switcher-message">No other trading accounts.</p>
              ) : (
                switcher.accounts.map((account) => {
                  const pending = switcher.switching === account.id;
                  const accountMode = account.mode?.name;
                  return (
                    <Button
                      variant="unstyled"
                      type="button"
                      className="account-switcher-current"
                      key={account.id}
                      disabled={!!switcher.switching || account.suspended}
                      onClick={() => switcher.select(account)}
                    >
                      <span className="account-switcher-label">
                        {accountMode && (
                          <Badge
                            variant="secondary"
                            className="account-card-mode"
                            data-demo={accountMode.toLowerCase() === "demo"}
                          >
                            {accountMode.toLowerCase()}
                          </Badge>
                        )}
                        <span>
                          #{account.account_number} {account.account_type?.name}
                        </span>
                        {account.suspended && <span className="ml-auto">Suspended</span>}
                      </span>
                      <span className="account-switcher-balance">
                        {pending ? (
                          <span role="status" className="flex items-center gap-2">
                            <Spinner /> Switching…
                          </span>
                        ) : amountsHidden ? (
                          <HiddenAmount wide />
                        ) : (
                          <>
                            {formatAmount(account.balance, "") ?? "—"}{" "}
                            <span>{account.currency?.code}</span>
                          </>
                        )}
                      </span>
                    </Button>
                  );
                })
              )}
            </div>
          )}
          {switcher.switchError && (
            <p className="account-switcher-message" role="alert">
              {switcher.switchError}
            </p>
          )}
          <details className="account-switcher-manage">
            <summary>
              Manage Accounts <ExternalLink size={14} aria-hidden="true" />
            </summary>
            <p>Manage your trading accounts in your WOXB dashboard.</p>
          </details>
        </PopoverContent>
      </Popover>
    </div>
  );
}
