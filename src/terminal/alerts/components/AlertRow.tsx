import { Button } from "@/src/components/ui/button";
import { Pencil, Repeat2, Trash2 } from "lucide-react";
import type { PriceAlert, PriceAlertTrigger } from "@/src/services/api/price-alerts/price-alerts.types";
import { InstrumentIcon } from "../../topbar/components/InstrumentIcon";
import { localTime, priceText } from "../utils/priceAlerts";
import type { PriceAlerts } from "../hooks/usePriceAlerts";

type Props = {
  item: PriceAlert | PriceAlertTrigger;
  alerts: PriceAlerts;
  onSymbol: (symbol: string) => void;
};

export function AlertRow({ item, alerts, onSymbol }: Props) {
  const instrument = alerts.identifySymbol(item.symbol, item.symbol_id);
  const { symbol, label, contractSize } = instrument;
  const trigger = "triggered_at" in item ? item : null;
  const side = item.price_side === "bid" ? "Bid" : "Ask";
  const targetPrice = priceText(symbol, Number(item.target_price), contractSize);

  return (
    <article className="alert-row">
      <div className="alert-symbol">
        <InstrumentIcon symbol={symbol} tab />
        <Button
          variant="ghost"
          size="sm"
          type="button"
          className="alert-link"
          onClick={() => onSymbol(symbol)}
        >
          <span className="truncate">{label}</span>
        </Button>
        {"recurring" in item && item.recurring && <Repeat2 size={15} aria-label="Recurring" />}
        {trigger && <small>Triggered</small>}
        {!trigger && "expires_at" in item && (
          <>
            <Button
              variant="ghost"
              size="icon-sm"
              className="text-muted-foreground"
              type="button"
              disabled={alerts.busy}
              aria-label={`Edit alert for ${label}`}
              onClick={() => {
                onSymbol(symbol);
                alerts.edit(item);
              }}
            >
              <Pencil size={15} />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              className="text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
              type="button"
              disabled={alerts.busy}
              aria-label={`Delete alert for ${label}`}
              onClick={() => void alerts.remove(item.id)}
            >
              <Trash2 size={15} />
            </Button>
          </>
        )}
      </div>

      <p className="alert-target"><span>{side}</span> {targetPrice}</p>
      {trigger && (
        <p>Triggered at {priceText(symbol, Number(trigger.triggered_price), contractSize)}</p>
      )}
      {item.note && <p className="alert-row-note">{item.note}</p>}
      {trigger && <small>{localTime(trigger.triggered_at)}</small>}
      {!trigger && "expires_at" in item && (
        <small>{item.expires_at ? "Expires " + localTime(item.expires_at) : "No expiration"}</small>
      )}
    </article>
  );
}
