import HiddenAmount from "../HiddenAmount";
import type { AccountDetail } from "../topbar/types/account";
import NetworkConnectionStatus from "./NetworkConnectionStatus";

const metrics = [
  ["Equity", "Equity"],
  ["Free Margin", "Free margin"],
  ["Margin", "Used margin"],
  ["Margin Level", "Margin level"],
];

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
      {metrics.map(([label, key]) => (
        <dl key={key}>
          <dt>{label}:</dt>
          <dd>{hidden ? <HiddenAmount /> : details.find((item) => item.label === key)?.value ?? "—"}</dd>
        </dl>
      ))}
      {!hidden && Number.isFinite(usage) && <div className="account-usage" title="Used margin as a percentage of equity">
        Margin usage <span><i style={{ width: Math.min(100, usage) + "%" }} /></span>{usage.toFixed(1)}%
      </div>}
      <NetworkConnectionStatus />
    </div>
  );
}
