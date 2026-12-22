import { Button } from "@/src/components/ui/button";
import { FilterTabs } from "@/src/components/ui/filter-tabs";
import { Input } from "@/src/components/ui/input";
import { Label } from "@/src/components/ui/label";
import { OptionSelect } from "@/src/components/ui/option-select";
import Skeleton from "@/src/components/ui/skeleton";
import { Switch } from "@/src/components/ui/switch";
import { AlarmClock, Pencil, Plus, Repeat2, Trash2, X } from "lucide-react";
import type { MarketQuotes } from "@/src/types/market";
import NumberStepper from "../order-panel/NumberStepper";
import { InstrumentIcon } from "../topbar/InstrumentIcon";
import { alertPrecision, isAlertPrice, priceText, priceUnits, quoteAlertPrice } from "./priceAlerts";
import { alertExpirations, type AlertDraft, type PriceAlerts } from "./usePriceAlerts";
import "./PriceAlerts.css";

type Props = {
  alerts: PriceAlerts;
  symbol: string;
  label: string;
  quotes: MarketQuotes;
  onClose: () => void;
  onSymbol: (symbol: string) => void;
};

function localTime(time: string) {
  return new Date(time).toLocaleString("en-US", {
    month: "short", day: "numeric", hour: "numeric", minute: "2-digit",
  });
}

function expirationLabel(expiry: AlertDraft["expiry"]) {
  if (expiry === "unchanged") return "Keep current expiration";
  if (expiry === "never") return "No expiration";
  return "Expire in " + expiry + (expiry === "1" ? " day" : " days");
}

function AlertEditor({ alerts, draft, quotes }: Pick<Props, "alerts" | "quotes"> & { draft: AlertDraft }) {
  const { symbol, label, side, price, expiry, recurring, note } = draft;
  const quote = quotes[symbol];
  const live = quote?.[side]?.price;
  const { contractSize } = alerts.identifySymbol(symbol, draft.symbolId);
  const { pip } = priceUnits(symbol);
  const precision = alertPrecision(symbol, contractSize);
  const valid = isAlertPrice(price ?? "");
  const missing = Boolean(draft.id && !alerts.active.some(item => item.id === draft.id));
  const expirationOptions = draft.id ? ["unchanged", ...alertExpirations] as const : alertExpirations;
  const update = (patch: Partial<AlertDraft>) => alerts.setDraft({ ...draft, ...patch });
  const cancel = () => alerts.setDraft(null);

  return (
    <form className="alert-editor" aria-label="Price alert" onSubmit={(event) => {
      event.preventDefault();
      if (valid && !missing && !alerts.busy) void alerts.save();
    }} onKeyDown={(event) => { if (event.key === "Escape" && !alerts.busy) cancel(); }}>
      <div className="alert-symbol">
        <InstrumentIcon symbol={symbol} tab />
        <strong>{label}</strong>
        <Button variant="outline" size="icon-xs" type="button" aria-label="Cancel price alert" onClick={cancel} disabled={alerts.busy}>
          <X size={16} />
        </Button>
      </div>
      <div className="alert-prices" title="Bid / Ask">
        {priceText(symbol, quote?.bid?.price, contractSize)} / {priceText(symbol, quote?.ask?.price, contractSize)}
      </div>
      <fieldset disabled={alerts.busy}>
        <Label inline htmlFor="alert-price">Alert price</Label>
        <NumberStepper id="alert-price" label="Alert price" autoFocus required placeholder="Enter price"
          increment={10 ** -precision} value={price ?? ""} stepBase={live}
          onValueChange={(value) => update({ price: value })} />
        <div className="alert-distance">
          {live === undefined ? "Waiting for quote" : valid ? Math.abs((Number(price) - live) / pip).toFixed(1) + " pips" : "—"}
        </div>
        {price && !valid && <p className="text-xs" role="alert">Enter a positive price with up to eight decimal places.</p>}
        <OptionSelect className="alert-select" label="Price type" value={side} options={["bid", "ask"] as const}
          format={(side) => side === "ask" ? "For Ask price" : "For Bid price"} onChange={(next) => {
            const value = quote?.[next]?.price;
            const currentQuotePrice = quoteAlertPrice(symbol, live, contractSize);
            const followsQuote = !price || Number(price) === Number(currentQuotePrice);
            update({ side: next, price: followsQuote && value ? quoteAlertPrice(symbol, value, contractSize) : price });
          }} />
        <OptionSelect className="alert-select" label="Expiration" value={expiry} options={expirationOptions}
          format={expirationLabel} onChange={(expiry) => update({ expiry })} />
        <Input embedded className="alert-note" aria-label="Note" placeholder="Note" maxLength={255} value={note}
          onChange={(event) => update({ note: event.target.value })} />
        <Label inline className="alert-recurring">
          <Switch aria-label="Recurring alert" checked={recurring} onCheckedChange={(recurring) => update({ recurring })} />
          Recurring alert
        </Label>
        {missing && <p role="status">This alert is no longer active.</p>}
        <Button variant="default" className="alert-primary" disabled={!valid || missing} type="submit">
          {alerts.busy ? "Saving…" : draft.id ? "Save changes" : "Add price alert"}
        </Button>
      </fieldset>
    </form>
  );
}

function AlertsSkeleton() {
  return (
    <div role="status">
      <span className="sr-only">Loading price alerts</span>
      {[0, 1, 2].map((row) => (
        <div className="alert-row space-y-2" key={row}>
          <Skeleton className="h-5 w-2/3" />
          <Skeleton className="h-4 w-1/2" />
          <Skeleton className="h-3 w-1/3" />
        </div>
      ))}
    </div>
  );
}

export default function PriceAlertsPanel({ alerts, symbol, label, quotes, onClose, onSymbol }: Props) {
  const { active, history, historyOpen, draft, busy, historyPage } = alerts;
  const items = historyOpen ? history?.alerts ?? [] : active;
  const loading = historyOpen ? alerts.historyLoading : alerts.activeLoading;
  const error = historyOpen ? alerts.historyError : alerts.activeError;
  const hasNextPage = Boolean(history && history.page * history.limit < history.total);

  function switchTab(tab: string) {
    if (historyOpen === (tab === "History")) return;
    alerts.setDraft(null);
    alerts.setHistoryOpen(tab === "History");
  }

  return (
    <section className="price-alerts" aria-label="Price alerts">
      <header>
        <h2 className="woxb-panel-title">Price alerts</h2>
        <Button variant="outline" size="icon-sm" type="button" aria-label="Close price alerts" onClick={onClose}>
          <X size={16} />
        </Button>
      </header>
      <div role="group" aria-label="Price alert views">
        <FilterTabs variant="button" className="alert-tabs" items={["Active", "History"]}
          active={historyOpen ? "History" : "Active"} setActive={switchTab} />
      </div>
      <div className="alert-content" aria-busy={loading}>
        {!historyOpen && alerts.writeError && <p className="mt-3 text-sm" role="alert">{alerts.writeError}</p>}
        {error && (
          <div className="my-3 flex items-center gap-2 text-sm">
            <p role="alert">{error}</p>
            <Button variant="outline" size="sm" type="button" onClick={alerts.refresh}>Retry</Button>
          </div>
        )}
        {loading ? <AlertsSkeleton /> : !historyOpen && draft ? (
          <AlertEditor alerts={alerts} draft={draft} quotes={quotes} />
        ) : (
          <>
            {!items.length && !error && (
              <div className="alert-empty">
                <AlarmClock size={32} strokeWidth={1.4} aria-hidden="true" />
                <strong>{historyOpen ? "No alert history" : "No active price alerts"}</strong>
                <p>{historyOpen ? "Triggered alerts will appear here."
                  : symbol ? "Get notified when " + label + " reaches your price." : "Select an instrument first."}</p>
              </div>
            )}
            {items.map((item) => {
              const instrument = alerts.identifySymbol(item.symbol, item.symbol_id);
              const trigger = "triggered_at" in item ? item : null;
              return (
                <article className="alert-row" key={item.id}>
                  <div className="alert-symbol">
                    <InstrumentIcon symbol={instrument.symbol} tab />
                    <Button variant="outline" size="sm" type="button" className="alert-link"
                      onClick={() => onSymbol(instrument.symbol)}>{instrument.label}</Button>
                    {"recurring" in item && item.recurring && <Repeat2 size={15} aria-label="Recurring" />}
                    {trigger ? <small>Triggered</small> : "expires_at" in item && (
                      <>
                        <Button variant="outline" size="icon-xs" type="button" disabled={busy}
                          aria-label={"Edit alert for " + instrument.label} onClick={() => {
                            onSymbol(instrument.symbol);
                            alerts.edit(item);
                          }}>
                          <Pencil size={15} />
                        </Button>
                        <Button variant="destructive_fill" size="icon-xs" type="button" disabled={busy}
                          aria-label={"Delete alert for " + instrument.label} onClick={() => void alerts.remove(item.id)}>
                          <Trash2 size={15} />
                        </Button>
                      </>
                    )}
                  </div>
                  <p>{item.price_side === "bid" ? "Bid" : "Ask"} {priceText(instrument.symbol, Number(item.target_price), instrument.contractSize)}</p>
                  {trigger && <p>Triggered at {priceText(instrument.symbol, Number(trigger.triggered_price), instrument.contractSize)}</p>}
                  {item.note && <p className="alert-row-note">{item.note}</p>}
                  {trigger ? <small>{localTime(trigger.triggered_at)}</small> : "expires_at" in item && (
                    <small>{item.expires_at ? "Expires " + localTime(item.expires_at) : "No expiration"}</small>
                  )}
                </article>
              );
            })}
            {!historyOpen && alerts.canCreate && (
              <div className="flex items-center justify-center w-full">
                <Button variant="default" className="alert-primary" type="button" disabled={busy} onClick={() => alerts.begin()}>
                  <Plus size={16} /> Add price alert
                </Button>
              </div>
            )}
            {historyOpen && (historyPage > 1 || hasNextPage) && (
              <nav aria-label="Alert history pages" className="mt-3 flex items-center gap-2 text-xs">
                <Button variant="outline" size="sm" type="button" disabled={historyPage <= 1}
                  onClick={() => alerts.setHistoryPage(historyPage - 1)}>Previous</Button>
                <span>Page {historyPage}</span>
                <Button variant="outline" size="sm" type="button" disabled={!hasNextPage}
                  onClick={() => alerts.setHistoryPage(historyPage + 1)}>Next</Button>
              </nav>
            )}
          </>
        )}
      </div>
    </section>
  );
}

export function AlertNotice({ alerts, onHistory }: { alerts: PriceAlerts; onHistory: () => void }) {
  const [item, ...others] = alerts.notice;
  if (!item) return null;

  const instrument = alerts.identifySymbol(item.symbol);
  return (
    <aside className="alert-notice" role="alert">
      <AlarmClock size={20} aria-hidden="true" />
      <Button variant="outline" size="sm" type="button" className="alert-details h-auto whitespace-normal py-1" onClick={onHistory}>
        <strong>{instrument.label} · {item.price_side === "bid" ? "Bid" : "Ask"} {priceText(instrument.symbol, Number(item.price), instrument.contractSize)}</strong>
        <span>Price alert triggered{others.length ? " · +" + others.length + " more" : ""}</span>
      </Button>
      <Button variant="outline" size="icon-sm" type="button" aria-label="Dismiss alert" onClick={alerts.dismiss}>
        <X size={16} />
      </Button>
    </aside>
  );
}
