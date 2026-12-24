import { useEffect, useRef, useState } from "react";
import { X } from "lucide-react";
import { Button } from "@/src/components/ui/button";
import { Button as ClientButton } from "@/src/components/ui/client-button";
import { Dialog, DialogContent, DialogTitle } from "@/src/components/ui/dialog";
import { addToast } from "@/src/components/ui/toast";
import type { ChangePendingOrder, PendingTradeOrder } from "@/src/services/api/trade/trade.types";
import type { MarketQuotes } from "@/src/types/market";
import { InstrumentIcon } from "../topbar/components/InstrumentIcon";
import NumberStepper from "./NumberStepper";
import ProtectionInput from "./ProtectionInput";
import type { EstimateAccount } from "./protectionEstimate";
import { useOrderDraft, type PendingEdit } from "./useOrderDraft";
import "./OrderPanel.css";
import "./ModifyPosition.css";

type Props = {
  edit: PendingEdit;
  current: PendingTradeOrder;
  symbol: string;
  quotes: MarketQuotes;
  account: EstimateAccount;
  onPreview: (order: PendingTradeOrder | null) => void;
  onSave: ChangePendingOrder;
  onDismiss: () => void;
};

export default function ModifyPendingOrder({ edit, current, symbol, quotes, account, onPreview, onSave, onDismiss }: Props) {
  const dialog = useRef<HTMLDivElement>(null);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState<{ message: string; prices: string }>();
  const draft = useOrderDraft(symbol, quotes, account, undefined, "Regular form", edit);
  const { order } = edit;
  const { entry, precision } = draft;
  const target = entry && draft.priceAt("take_profit", entry);
  const stop = entry && draft.priceAt("stop_loss", entry);
  const prices = [entry, target, stop].join("/");
  const failure = failed?.prices === prices ? failed.message : "";
  const kind = order.pending_type === "limit" ? "Limit" : "Stop";
  const above = (order.type === "Buy") === (order.pending_type === "stop");
  const stale = current.updated_at !== order.updated_at || current.type !== order.type || current.pending_type !== order.pending_type
    || Number(current.lots) !== Number(order.lots) || Number(current.entry_price) !== Number(order.entry_price)
    || Number(current.take_profit ?? 0) !== Number(order.take_profit ?? 0) || Number(current.stop_loss ?? 0) !== Number(order.stop_loss ?? 0);
  const changed = entry !== Number(order.entry_price) || (target ?? 0) !== Number(order.take_profit ?? 0)
    || (stop ?? 0) !== Number(order.stop_loss ?? 0);
  const entryError = !entry ? "Enter a positive open price."
    : draft.entryError || (!draft.pendingType ? draft.entryHint
      : draft.pendingType !== order.pending_type
        ? `For a ${order.type} ${kind}, enter a price ${above ? "above" : "below"} the ${order.type === "Buy" ? "ask" : "bid"}.`
        : "");
  const priceError = [entry, target, stop].some(value => value && Number(value.toFixed(precision)) !== value)
    ? "Use at most " + precision + " decimal places." : "";
  const valid = !stale && !failure && !entryError && !priceError && !draft.errorFor("take_profit", order.type)
    && !draft.errorFor("stop_loss", order.type);

  useEffect(() => {
    onPreview(valid && changed && entry ? {
      ...order, entry_price: String(entry), take_profit: target ? String(target) : null, stop_loss: stop ? String(stop) : null,
    } : null);
  }, [valid, changed, entry, target, stop, order, onPreview]);

  async function confirm() {
    if (!valid || !changed || !entry || saving) return;
    setSaving(true);
    try {
      const error = await onSave(order, { entry_price: entry, take_profit: target, stop_loss: stop });
      if (error) setFailed({ message: error, prices });
      else {
        addToast({ type: "success", title: "Pending order modified." });
        onDismiss();
      }
    } catch {
      setFailed({ message: "Update unconfirmed. Check your pending orders.", prices });
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open disablePointerDismissal onOpenChange={open => { if (!open && !saving) onDismiss(); }}>
      <DialogContent className="modify-position block overflow-y-auto" ref={dialog} showCloseButton={false}
        overlayClassName="bg-transparent backdrop-blur-none!"
        initialFocus={() => dialog.current?.querySelector<HTMLInputElement>(`input[name="${edit.level}"]`)}
        onKeyDown={event => { if (event.key !== "Escape") event.stopPropagation(); }}>
        <DialogTitle className="sr-only">Modify pending order for {symbol}</DialogTitle>
        <header className="mb-4">
          <div className="order-header">
            <InstrumentIcon symbol={symbol} tab />
            <strong className="woxb-panel-title">{symbol}</strong>
            <span>{Number(order.lots)} lots</span>
          </div>
          <b data-side={order.type}>{order.type} {kind}</b>
          <Button variant="ghost" size="icon-xs" type="button" aria-label="Close pending order editor" disabled={saving} onClick={onDismiss}>
            <X size={16} />
          </Button>
        </header>
        <fieldset disabled={saving || stale}>
          <div>
            <div className="order-label">Open price</div>
            <NumberStepper name="entry_price" label="Open price" increment={draft.pipSize} value={draft.entryPrice}
              stepBase={draft.entryStepBase} aria-invalid={!!entryError} onValueChange={draft.setEntryPrice} required />
            {entryError && <p role="alert">{entryError}</p>}
          </div>
          <ProtectionInput level="take_profit" order={draft} />
          <ProtectionInput level="stop_loss" order={draft} />
        </fieldset>
        {stale && !saving ? <p role="alert">Order changed. Reopen it to review the latest prices.</p>
          : (priceError || failure) && <p role="alert">{priceError || failure}</p>}
        <ClientButton type="button" className="modify-confirm w-full" disabled={!valid || !changed || saving}
          loading={saving} loadingText="Modifying" onClick={confirm}>
          Modify pending order
        </ClientButton>
      </DialogContent>
    </Dialog>
  );
}
