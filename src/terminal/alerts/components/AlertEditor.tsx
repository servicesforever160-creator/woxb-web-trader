import { Button } from "@/src/components/ui/button";
import { Card } from "@/src/components/ui/card";
import { Input } from "@/src/components/ui/input";
import { Label } from "@/src/components/ui/label";
import { OptionSelect } from "@/src/components/ui/option-select";
import { Switch } from "@/src/components/ui/switch";
import { X } from "lucide-react";
import type { MarketQuotes } from "@/src/types/market";
import NumberStepper from "../../order-panel/NumberStepper";
import { InstrumentIcon } from "../../topbar/components/InstrumentIcon";
import { alertExpirations } from "../constants/priceAlerts";
import type { AlertDraft } from "../types/priceAlerts";
import {
  alertPrecision,
  expirationLabel,
  isAlertPrice,
  priceText,
  priceUnits,
  quoteAlertPrice,
} from "../utils/priceAlerts";
import type { PriceAlerts } from "../hooks/usePriceAlerts";

type Props = {
  alerts: PriceAlerts;
  draft: AlertDraft;
  quotes: MarketQuotes;
};

export function AlertEditor({ alerts, draft, quotes }: Props) {
  const { symbol, label, side, price, expiry, recurring, note } = draft;
  const quote = quotes[symbol];
  const live = quote?.[side]?.price;
  const { contractSize } = alerts.identifySymbol(symbol, draft.symbolId);
  const { pip } = priceUnits(symbol);
  const precision = alertPrecision(symbol, contractSize);
  const valid = isAlertPrice(price ?? "");
  const missing = Boolean(draft.id && !alerts.active.some(item => item.id === draft.id));
  const expirationOptions = draft.id ? ["unchanged", ...alertExpirations] as const : alertExpirations;
  const submitLabel = draft.id ? "Save changes" : "Add price alert";

  let distance = "—";
  if (live === undefined) {
    distance = "Waiting for quote";
  } else if (valid) {
    const pips = Math.abs((Number(price) - live) / pip);
    distance = `${pips.toFixed(1)} pips`;
  }

  function update(patch: Partial<AlertDraft>) {
    alerts.setDraft({ ...draft, ...patch });
  }

  function cancel() {
    alerts.setDraft(null);
  }

  function changePriceSide(next: AlertDraft["side"]) {
    const value = quote?.[next]?.price;
    const currentQuotePrice = quoteAlertPrice(symbol, live, contractSize);
    const followsQuote = !price || Number(price) === Number(currentQuotePrice);

    update({
      side: next,
      price: followsQuote && value ? quoteAlertPrice(symbol, value, contractSize) : price,
    });
  }

  return (
    <Card size="panel" className="alert-editor bg-card! overflow-visible border-0 shadow-shadow! dark:border-1 border-border dark:shadow-border! shadow-lg!">
      <form
        aria-label="Price alert"
        onSubmit={(event) => {
          event.preventDefault();
          if (valid && !missing && !alerts.busy) void alerts.save();
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape" && !alerts.busy) cancel();
        }}
      >
        <div className="alert-symbol">
          <InstrumentIcon symbol={symbol} tab />
          <strong>{label}</strong>
          <Button
            variant="outline"
            size="icon-xs"
            type="button"
            aria-label="Cancel price alert"
            onClick={cancel}
            disabled={alerts.busy}
          >
            <X size={16} />
          </Button>
        </div>
        <div className="alert-prices" title="Bid / Ask">
          {priceText(symbol, quote?.bid?.price, contractSize)}
          {" / "}
          {priceText(symbol, quote?.ask?.price, contractSize)}
        </div>
        <fieldset disabled={alerts.busy}>
          <Label inline htmlFor="alert-price">Alert price</Label>
          <NumberStepper
            id="alert-price"
            label="Alert price"
            autoFocus
            required
            placeholder="Enter price"
            increment={10 ** -precision}
            value={price ?? ""}
            stepBase={live}
            onValueChange={(value) => update({ price: value })}
          />
          <div className="alert-distance">{distance}</div>
          {price && !valid && (
            <p className="text-xs" role="alert">
              Enter a positive price with up to eight decimal places.
            </p>
          )}

          <OptionSelect
            className="alert-select"
            label="Price type"
            value={side}
            options={["bid", "ask"] as const}
            format={(side) => side === "ask" ? "For Ask price" : "For Bid price"}
            onChange={changePriceSide}
          />
          <OptionSelect
            className="alert-select"
            label="Expiration"
            value={expiry}
            options={expirationOptions}
            format={expirationLabel}
            onChange={(expiry) => update({ expiry })}
          />
          <Input
            embedded
            className="alert-note"
            aria-label="Note"
            placeholder="Note"
            maxLength={255}
            value={note}
            onChange={(event) => update({ note: event.target.value })}
          />
          <Label inline className="alert-recurring">
            <Switch
              aria-label="Recurring alert"
              checked={recurring}
              onCheckedChange={(recurring) => update({ recurring })}
            />
            Recurring alert
          </Label>
          {missing && <p role="status">This alert is no longer active.</p>}
          <div className="flex justify-center w-full">
            <Button
              variant="default"
              className="flex min-h-10 w-full"
              disabled={!valid || missing}
              type="submit"
            >
              {alerts.busy ? "Saving…" : submitLabel}
            </Button>
          </div>
        </fieldset>
      </form>
    </Card>
  );
}
