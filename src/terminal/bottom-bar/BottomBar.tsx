import HiddenAmount from "../HiddenAmount";
import type { AccountDetail } from "../topbar/types/account";
import NetworkConnectionStatus from "./NetworkConnectionStatus";

const metrics = ["Equity", "Free margin", "Used margin", "Margin level"];

export default function BottomBar({ details, hidden }: {
  details: AccountDetail[];
  hidden: boolean;
}) {
  const amount = (key: string) => Number(details.find(item => item.label === key)?.value.split(" ")[0].replaceAll(",", ""));
  const equity = amount("Equity");
  const used = amount("Used margin");
  const usage = equity > 0 && used >= 0 ? used / equity * 100 : NaN;
  return (
    <div className="bottom-bar-panel">
      <dl className="margin-metrics" aria-label="Account margin">
        {metrics.map(label => (
          <div key={label}>
            <dt className="woxb-metric-label">{label}</dt>
            <dd className="woxb-metric-value">{hidden ? <HiddenAmount /> : details.find(item => item.label === label)?.value ?? "—"}</dd>
          </div>
        ))}
        {!hidden && Number.isFinite(usage) && (
          <div className="account-usage" title="Used margin as a percentage of equity">
            <dt className="woxb-metric-label">Margin usage</dt>
            <dd className="woxb-metric-value">
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none" strokeWidth="3" aria-hidden="true">
                <circle cx="8" cy="8" r="6" stroke="var(--terminal-muted)" />
                <circle cx="8" cy="8" r="6" stroke="var(--primary)" pathLength="100"
                  strokeDasharray={`${Math.min(100, usage)} 100`} transform="rotate(-90 8 8)" />
              </svg>
              {usage.toFixed(1)}%
            </dd>
          </div>
        )}
      </dl>
      <NetworkConnectionStatus />
    </div>
  );
}
