import { OptionSelect } from "@/src/components/ui/option-select";
import { TabNav } from "@/src/components/ui/tabs";
import { Label } from "@/src/components/ui/label";
import { Input } from "@/src/components/ui/input";
import { useState } from "react";
import { Button } from "@/src/components/ui/button";
import { Switch } from "@/src/components/ui/switch";
import { AlarmClock, Pencil, Plus, Repeat2, Trash2, X } from "lucide-react";
import type { MarketQuotes } from "@/src/types/market";
import { InstrumentIcon } from "../topbar/InstrumentIcon";
import NumberStepper from "../order-panel/NumberStepper";
import { priceText, priceUnits } from "./priceAlerts";
import type { AlertDraft, PriceAlerts } from "./usePriceAlerts";
import "./PriceAlerts.css";

type Props = {
  alerts: PriceAlerts;
  symbol: string;
  label: string;
  quotes: MarketQuotes;
  onClose: () => void;
  onSymbol: (symbol: string) => void;
};

function localTime(time: number) {
  return new Date(time).toLocaleString("en-US", {
    month: "short", day: "numeric", hour: "numeric", minute: "2-digit",
  });
}

function AlertEditor({ alerts, draft, quotes }: Pick<Props, "alerts" | "quotes"> & { draft: AlertDraft }) {
  const { symbol, label, side, price, days, recurring, note } = draft;
  const quote = quotes[symbol];
  const live = quote?.[side]?.price;
  const { pip, precision } = priceUnits(symbol);
  const valid = Number.isFinite(Number(price)) && Number(price) > 0;
  const missing = draft.id && !alerts.active.some(item => item.id === draft.id);
  const update = (patch: Partial<AlertDraft>) => alerts.setDraft({ ...draft, ...patch });
  const cancel = () => alerts.setDraft(null);

  return (
    <form className="alert-editor" aria-label="Price alert" onSubmit={event => {
      event.preventDefault();
      alerts.save();
    }} onKeyDown={event => { if (event.key === "Escape") cancel(); }}>
      <div className="alert-symbol">
        <InstrumentIcon symbol={symbol} tab />
        <strong>{label}</strong>
        <Button variant="ghost" size="icon-xs" type="button" aria-label="Cancel price alert" onClick={cancel}><X size={16} /></Button>
      </div>
      <div className="alert-prices" title="Bid / Ask">{priceText(symbol, quote?.bid?.price)} / {priceText(symbol, quote?.ask?.price)}</div>
      <Label inline htmlFor="alert-price">Alert price</Label>
      <NumberStepper id="alert-price" label="Alert price" autoFocus required placeholder="Enter price"
        increment={10 ** -precision} value={price ?? ""} stepBase={live}
        onValueChange={value => update({ price: value })} />
      <div className="alert-distance">
        {live === undefined ? "Waiting for quote" : valid ? Math.abs((Number(price) - live) / pip).toFixed(1) + " pips" : "—"}
      </div>
      <OptionSelect className="alert-select" label="Price type" value={side} options={["bid", "ask"] as const}
        format={side => side === "ask" ? "For Ask price" : "For Bid price"} onChange={next => {
          const value = quote?.[next]?.price;
          update({ side: next, price: (!price || Number(price) === live) && value ? String(value) : price });
        }} />
      <OptionSelect className="alert-select" label="Expiration" value={days} options={[1, 7, 30]}
        format={days => "Expire in " + days + (days === 1 ? " day" : " days")} onChange={days => update({ days })} />
      <Input embedded className="alert-note" aria-label="Note" placeholder="Note" maxLength={160} value={note}
        onChange={event => update({ note: event.target.value })} />
      <Label inline className="alert-recurring">
        <Switch aria-label="Recurring alert" checked={recurring} onCheckedChange={recurring => update({ recurring })} />
        Recurring alert
      </Label>
      {missing && <p role="status">This alert is no longer active.</p>}
      <Button className="alert-primary" disabled={!valid || !!missing} type="submit">
        {draft.id ? "Save changes" : "Add price alert"}
      </Button>
    </form>
  );
}

export default function PriceAlertsPanel({ alerts, symbol, label, quotes, onClose, onSymbol }: Props) {
  const [confirmClear, setConfirmClear] = useState(false);
  const { active, history, historyOpen, draft } = alerts;
  const items = historyOpen ? history : active;
  function switchTab(history: boolean) {
    alerts.setDraft(null);
    alerts.setHistoryOpen(history);
    setConfirmClear(false);
  }
  return (
    <section className="price-alerts" aria-label="Price alerts">
      <header>
        <h2 className="woxb-panel-title">Price alerts</h2>
        <Button variant="ghost" size="icon-sm" className="icon-button" aria-label="Close price alerts" onClick={onClose}><X size={16} /></Button>
      </header>
      <TabNav label="Price alert views" className="alert-tabs" value={historyOpen ? "history" : "active"}
        tabs={[{ value: "active", label: "Active" }, { value: "history", label: "History" }]}
        onChange={value => switchTab(value === "history")} />
      <div className="alert-content">
        {alerts.unsaved && <p role="alert">Browser storage unavailable. Changes only apply in this tab.</p>}
        {!historyOpen && draft ? (
          <AlertEditor alerts={alerts} draft={draft} quotes={quotes} />
        ) : (
          <>
            {!items.length && <div className="alert-empty">
              <AlarmClock size={32} strokeWidth={1.4} />
              <strong>{historyOpen ? "No alert history" : "No active price alerts"}</strong>
              <p>{historyOpen ? "Triggered and expired alerts will appear here."
                : symbol ? "Get notified when " + label + " reaches your price." : "Select an instrument first."}</p>
            </div>}
            {items.map((item, index) => {
              const event = "status" in item ? history[index] : null;
              return (
                <article className="alert-row" key={item.id + "-" + (event?.time ?? "active") + "-" + index}>
                  <div className="alert-symbol">
                    <InstrumentIcon symbol={item.symbol} tab />
                    <Button variant="unstyled" className="alert-link" onClick={() => onSymbol(item.symbol)}>{item.label}</Button>
                    {item.recurring && <Repeat2 size={15} aria-label="Recurring" />}
                    {event ? <small>{event.status}</small> : <>
                      <Button variant="unstyled" aria-label={"Edit alert for " + item.label} onClick={() => {
                        onSymbol(item.symbol);
                        alerts.edit(item);
                      }}><Pencil size={15} /></Button>
                      <Button variant="unstyled" aria-label={"Delete alert for " + item.label} onClick={() => alerts.remove(item.id)}><Trash2 size={15} /></Button>
                    </>}
                  </div>
                  <p>{item.side === "bid" ? "Bid" : "Ask"} {priceText(item.symbol, item.price)}</p>
                  {item.note && <p className="alert-row-note">{item.note}</p>}
                  <small>{event ? localTime(event.time) : "Expires " + localTime(item.expires)}</small>
                </article>
              );
            })}
            {!historyOpen && symbol && <Button className="alert-primary" onClick={() => alerts.begin()}>
              <Plus size={16} /> Add price alert
            </Button>}
            {historyOpen && history.length > 0 && <div className="alert-clear">
              {confirmClear && <Button variant="unstyled" onClick={() => setConfirmClear(false)}>Cancel</Button>}
              <Button variant="unstyled" onClick={() => {
                if (confirmClear) alerts.clearHistory();
                setConfirmClear(!confirmClear);
              }}>{confirmClear ? "Confirm clear history" : "Clear history"}</Button>
            </div>}
            <p className="alert-hint">Alerts run in this browser while Web Trader is open and receiving quotes.</p>
          </>
        )}
      </div>
    </section>
  );
}

export function AlertNotice({ alerts, onHistory }: { alerts: PriceAlerts; onHistory: () => void }) {
  const [item, ...others] = alerts.notice;
  if (!item) return null;
  return <aside className="alert-notice" role="alert">
    <AlarmClock size={20} />
    <Button variant="unstyled" className="alert-details" onClick={onHistory}>
      <strong>{item.label} · {item.side === "bid" ? "Bid" : "Ask"} {priceText(item.symbol, item.price)}</strong>
      <span>{item.note || "Price alert triggered"}</span>
      {others.length > 0 && <span>+{others.length} more</span>}
    </Button>
    <Button variant="ghost" size="icon-sm" className="icon-button" aria-label="Dismiss alert" onClick={alerts.dismiss}><X size={16} /></Button>
  </aside>;
}
