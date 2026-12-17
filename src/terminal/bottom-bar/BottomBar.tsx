import { Signal, SignalZero } from "lucide-react";
import { useEffect, useState } from "react";
import HiddenAmount from "../HiddenAmount";
import type { AccountDetail } from "../topbar/accountDetails";

const metrics = [
  ["Equity", "Equity"],
  ["Free Margin", "Free margin"],
  ["Margin", "Used margin"],
  ["Margin Level", "Margin level"],
];

export default function BottomBar({ details, hidden, isConnected }: {
  details: AccountDetail[];
  hidden: boolean;
  isConnected: () => boolean;
}) {
  const [connected, setConnected] = useState(false);
  useEffect(() => {
    const timer = window.setInterval(() => setConnected(isConnected()), 1500);
    return () => window.clearInterval(timer);
  }, [isConnected]);
  const Status = connected ? Signal : SignalZero;
  return (
    <div className="bottom-bar-panel">
      {metrics.map(([label, key]) => (
        <dl key={key}>
          <dt>{label}:</dt>
          <dd>{hidden ? <HiddenAmount /> : details.find((item) => item.label === key)?.value ?? "—"}</dd>
        </dl>
      ))}
      <span className="connection" data-connected={connected} title={connected ? "Connected" : "Disconnected"}>
        <Status size={19} aria-label={connected ? "Connected" : "Disconnected"} />
      </span>
    </div>
  );
}
