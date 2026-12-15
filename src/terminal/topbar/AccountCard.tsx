import "./AccountCard.css";
import { ChevronDown, EyeOff, Wallet } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { Button } from "@/src/components/ui/button";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/src/components/ui/popover";
import { Switch } from "@/src/components/ui/switch";
import type { AccountDetail } from "./accountDetails";
import { readHideBalance, saveHideBalance } from "./accountPreferences";

const METRICS = [
  { key: "Balance", label: "Balance" },
  { key: "Equity", label: "Equity" },
  { key: "Used margin", label: "Margin used" },
  { key: "Free margin", label: "Free margin" },
  { key: "Margin level", label: "Margin level" },
  { key: "Leverage", label: "Account leverage" },
] as const;

type AccountCardProps = {
  details: AccountDetail[];
};

export default function AccountCard({ details }: AccountCardProps) {
  const privacyLabel = useId();
  const [hideBalance, setHideBalance] = useState<boolean>();
  const [saving, setSaving] = useState(false);
  const [storageError, setStorageError] = useState("");

  useEffect(() => {
    let active = true;

    void readHideBalance().then(
      (hidden) => { if (active) setHideBalance(hidden); },
      () => {
        if (!active) return;

        setHideBalance(true);
        setStorageError("Could not load your privacy preference.");
      },
    );

    return () => { active = false; };
  }, []);

  async function changeBalanceVisibility(hidden: boolean) {
    setHideBalance(hidden);
    setSaving(true);
    setStorageError("");

    try {
      await saveHideBalance(hidden);
    } catch {
      setStorageError("Could not save this preference for your next visit.");
    } finally {
      setSaving(false);
    }
  }

  if (!details.length) return null;

  const values = new Map(details.map(({ label, value }) => [label, value]));
  const name = values.get("Account") ?? "Trading account";
  const number = values.get("Account number");
  const identity = number ? `#${number}` : name;
  const mode = values.get("Mode");
  const amountsHidden = hideBalance !== false;

  return (
    <Popover>
      <PopoverTrigger
        render={<Button variant="unstyled" type="button" className="topbar-account" />}
        aria-label={`Trading account details, ${identity}${amountsHidden ? ", balance hidden" : ""}`}
      >
        <span className="account-card-identity">
          {mode && <span className="account-card-mode">{mode}</span>}
          <span className="account-card-number">{identity}</span>
        </span>

        <span className="account-card-summary">
          {amountsHidden ? <EyeOff size={15} aria-hidden="true" /> : values.get("Balance") ?? "—"}
          <ChevronDown className="account-card-chevron" size={14} aria-hidden="true" />
        </span>
      </PopoverTrigger>

      <PopoverContent
        align="end"
        sideOffset={8}
        animation="fade-scale"
        className="account-card-popover w-80 max-w-[calc(100vw-1rem)] gap-0 rounded-xl p-0"
      >
        <div className="account-card-heading">
          <span className="account-card-icon"><Wallet size={18} aria-hidden="true" /></span>
          <div className="min-w-0">
            <PopoverTitle className="truncate font-semibold" title={name}>{name}</PopoverTitle>
            {number && <p className="account-card-subtitle">Account #{number}</p>}
          </div>
          {mode && <span className="account-card-mode">{mode}</span>}
        </div>

        <dl className="account-card-metrics">
          {METRICS.map(({ key, label }) => {
            const masked = amountsHidden && key !== "Leverage";
            const value = values.get(key);

            return (
              <div key={key} className="account-card-metric">
                <dt>{label}</dt>
                <dd>
                  {masked ? <span aria-label="Hidden">••••</span> : value ?? <span aria-label="Unavailable">—</span>}
                </dd>
              </div>
            );
          })}
        </dl>

        <div className="account-card-privacy">
          <div className="account-card-privacy-control">
            <EyeOff size={16} aria-hidden="true" />
            <span id={privacyLabel}>Hide balance</span>
            <Switch
              aria-labelledby={privacyLabel}
              checked={amountsHidden}
              disabled={hideBalance === undefined || saving}
              onCheckedChange={changeBalanceVisibility}
            />
          </div>
          {storageError && <p className="account-card-storage-error" role="status">{storageError}</p>}
        </div>
      </PopoverContent>
    </Popover>
  );
}
