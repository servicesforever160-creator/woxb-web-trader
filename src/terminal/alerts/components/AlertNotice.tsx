import { Button } from "@/src/components/ui/button";
import { Card } from "@/src/components/ui/card";
import { AlarmClock, X } from "lucide-react";
import { priceText } from "../utils/priceAlerts";
import type { PriceAlerts } from "../hooks/usePriceAlerts";

type Props = {
  alerts: PriceAlerts;
  onHistory: () => void;
};

export function AlertNotice({ alerts, onHistory }: Props) {
  const [item, ...others] = alerts.notice;
  if (!item) return null;

  const { symbol, label, contractSize } = alerts.identifySymbol(item.symbol);
  const side = item.price_side === "bid" ? "Bid" : "Ask";
  const price = priceText(symbol, Number(item.price), contractSize);

  return (
    <Card size="panel" className="alert-notice overflow-visible" role="alert">
      <AlarmClock size={20} aria-hidden="true" />
      <Button
        variant="outline"
        size="sm"
        type="button"
        className="alert-details h-auto whitespace-normal py-1"
        onClick={onHistory}
      >
        <strong>{label} · {side} {price}</strong>
        <span>Price alert triggered{others.length ? ` · +${others.length} more` : ""}</span>
      </Button>
      <Button
        variant="outline"
        size="icon-sm"
        type="button"
        aria-label="Dismiss alert"
        onClick={alerts.dismiss}
      >
        <X size={16} />
      </Button>
    </Card>
  );
}
