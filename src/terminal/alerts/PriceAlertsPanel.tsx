import { useState } from "react";
import { AlarmClock, ChevronDown, Pencil, Plus, Repeat2, Trash2, X } from "lucide-react";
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
        <button type="button" aria-label="Cancel price alert" onClick={cancel}><X size={16} /></button>
      </div>
      <div className="alert-prices" title="Bid / Ask">{priceText(symbol, quote?.bid?.price)} / {priceText(symbol, quote?.ask?.price)}</div>
      <label htmlFor="alert-price">Alert price</label>
      <NumberStepper id="alert-price" label="Alert price" autoFocus required placeholder="Enter price"
        increment={10 ** -precision} value={price ?? ""} stepBase={live}
        onValueChange={value => update({ price: value })} />
      <div className="alert-distance">
        {live === undefined ? "Waiting for quote" : valid ? Math.abs((Number(price) - live) / pip).toFixed(1) + " pips" : "—"}
      </div>
      <div className="alert-select">
        <select aria-label="Price type" value={side} onChange={event => {
          const next = event.target.value === "ask" ? "ask" : "bid";
          const value = quote?.[next]?.price;
          update({ side: next, price: (!price || Number(price) === live) && value ? String(value) : price });
        }}>
          <option value="bid">For Bid price</option>
          <option value="ask">For Ask price</option>
        </select>
        <ChevronDown size={16} />
      </div>
      <div className="alert-select">
        <select aria-label="Expiration" value={days} onChange={event => update({ days: Number(event.target.value) })}>
          <option value={1}>Expire in 1 day</option>
          <option value={7}>Expire in 7 days</option>
          <option value={30}>Expire in 30 days</option>
        </select>
        <ChevronDown size={16} />
      </div>
      <input className="alert-note" aria-label="Note" placeholder="Note" maxLength={160} value={note}
        onChange={event => update({ note: event.target.value })} />
      <button type="button" role="switch" aria-checked={recurring} className="alert-recurring"
        onClick={() => update({ recurring: !recurring })}>
        <span aria-hidden /> Recurring alert
      </button>
      {missing && <p role="status">This alert is no longer active.</p>}
      <button className="alert-primary" disabled={!valid || !!missing} type="submit">
        {draft.id ? "Save changes" : "Add price alert"}
      </button>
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
        <h2>Price alerts</h2>
        <button className="icon-button" aria-label="Close price alerts" onClick={onClose}><X size={16} /></button>
      </header>
      <div className="alert-tabs" role="group" aria-label="Price alert views">
        <button aria-pressed={!historyOpen} onClick={() => switchTab(false)}>Active</button>
        <button aria-pressed={historyOpen} onClick={() => switchTab(true)}>History</button>
      </div>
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
                    <button className="alert-link" onClick={() => onSymbol(item.symbol)}>{item.label}</button>
                    {item.recurring && <Repeat2 size={15} aria-label="Recurring" />}
                    {event ? <small>{event.status}</small> : <>
                      <button aria-label={"Edit alert for " + item.label} onClick={() => {
                        onSymbol(item.symbol);
                        alerts.edit(item);
                      }}><Pencil size={15} /></button>
                      <button aria-label={"Delete alert for " + item.label} onClick={() => alerts.remove(item.id)}><Trash2 size={15} /></button>
                    </>}
                  </div>
                  <p>{item.side === "bid" ? "Bid" : "Ask"} {priceText(item.symbol, item.price)}</p>
                  {item.note && <p className="alert-row-note">{item.note}</p>}
                  <small>{event ? localTime(event.time) : "Expires " + localTime(item.expires)}</small>
                </article>
              );
            })}
            {!historyOpen && symbol && <button className="alert-primary" onClick={() => alerts.begin()}>
              <Plus size={16} /> Add price alert
            </button>}
            {historyOpen && history.length > 0 && <div className="alert-clear">
              {confirmClear && <button onClick={() => setConfirmClear(false)}>Cancel</button>}
              <button onClick={() => {
                if (confirmClear) alerts.clearHistory();
                setConfirmClear(!confirmClear);
              }}>{confirmClear ? "Confirm clear history" : "Clear history"}</button>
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
    <button className="alert-details" onClick={onHistory}>
      <strong>{item.label} · {item.side === "bid" ? "Bid" : "Ask"} {priceText(item.symbol, item.price)}</strong>
      <span>{item.note || "Price alert triggered"}</span>
      {others.length > 0 && <span>+{others.length} more</span>}
    </button>
    <button className="icon-button" aria-label="Dismiss alert" onClick={alerts.dismiss}><X size={16} /></button>
  </aside>;
}
