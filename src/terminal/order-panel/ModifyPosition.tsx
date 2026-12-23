import { Dialog, DialogContent, DialogTitle } from "@/src/components/ui/dialog";
import { TabNav } from "@/src/components/ui/tabs";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/src/components/ui/button";
import { Button as ClientButton } from "@/src/components/ui/client-button";
import { X } from "lucide-react";
import type { ChangeProtection, ProtectionChange, Trade, TradeProtectionLevel } from "@/src/services/api/trade/trade.types";
import type { MarketQuotes } from "@/src/types/market";
import { InstrumentIcon } from "../topbar/InstrumentIcon";
import { positionMark } from "../positions/positionMark";
import ProtectionInput from "./ProtectionInput";
import { direction, protectionFormat, type ProtectionField } from "./useOrderDraft";
import { protectionEstimate, type EstimateAccount } from "./protectionEstimate";
import "./OrderPanel.css";
import "./ModifyPosition.css";

export type PositionEdit = { trade: Trade; level: TradeProtectionLevel; price?: number };

type Props = {
  edit: PositionEdit;
  trade: Trade;
  symbol: string;
  quotes: MarketQuotes;
  account: EstimateAccount;
  onPreview: (levels: Pick<Trade, "stop_loss" | "take_profit">) => void;
  onSave: ChangeProtection;
  onDismiss: () => void;
};

function initialField(edit: PositionEdit, level: TradeProtectionLevel): ProtectionField {
  const price = level === edit.level && edit.price !== undefined ? edit.price : Number(edit.trade[level]);
  return { unit: "price", value: Number.isFinite(price) && price > 0 ? String(price) : "" };
}

export default function ModifyPosition({ edit, trade, symbol, quotes, account, onPreview, onSave, onDismiss }: Props) {
  const dialog = useRef<HTMLDivElement>(null);
  const [fields, setFields] = useState(() => ({
    stop_loss: initialField(edit, "stop_loss"),
    take_profit: initialField(edit, "take_profit"),
  }));
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState("");
  const { pipSize, precision } = protectionFormat(symbol);
  const entry = Number(trade.open_price);
  const side = trade.type;
  const { price: current, pnl, estimated } = positionMark(trade, quotes, account.currency);
  const formatPrice = (price: number) => price > 0
    ? price.toLocaleString("en-US", { minimumFractionDigits: precision, maximumFractionDigits: precision }) : "—";

  function priceAt(level: TradeProtectionLevel, base: number) {
    const field = fields[level];
    const value = Number(field.value);
    if (!Number.isFinite(value) || value <= 0) return;
    if (field.unit === "price") return value;
    return Number((base + direction(side, level) * value * pipSize).toFixed(precision));
  }

  function errorFor(level: TradeProtectionLevel) {
    const value = priceAt(level, entry);
    const original = Number(edit.trade[level]) || 0;
    if (!fields[level].value && !original) return "";
    if (!value || value <= 0 || !Number.isFinite(value)) return "Enter a positive price or distance.";
    if (value === original) return "";
    if (Number(value.toFixed(precision)) !== value) return "Use at most " + precision + " decimal places.";
    const sign = direction(side, level);
    if (current > 0 && (value - current) * sign <= 0) {
      return "Price must be " + (sign > 0 ? "above " : "below ") + formatPrice(current) + ".";
    }
    return "";
  }

  const order = {
    ...fields, side, entry, reference: current || entry, precision, pipSize, priceAt, errorFor,
    setLevel(level: TradeProtectionLevel, field: ProtectionField) {
      setFailure("");
      setFields(previous => ({ ...previous, [level]: field }));
    },
    estimate(level: TradeProtectionLevel) {
      const price = priceAt(level, entry);
      if (price && Number.isFinite(price)) {
        return protectionEstimate({ symbol, side, volume: trade.lots, entry, price, pipSize, account, quotes });
      }
    },
  };

  // Never overwrite a protection change received from another session.
  const changedElsewhere = (["take_profit", "stop_loss"] as const).some(level =>
    (Number(trade[level]) || 0) !== (Number(edit.trade[level]) || 0));
  const stop = priceAt("stop_loss", entry);
  const target = priceAt("take_profit", entry);
  const stopError = errorFor("stop_loss");
  const targetError = errorFor("take_profit");
  const newStop = !changedElsewhere && !stopError && stop !== Number(edit.trade.stop_loss) ? stop : undefined;
  const newTarget = !changedElsewhere && !targetError && target !== Number(edit.trade.take_profit) ? target : undefined;
  useEffect(() => {
    onPreview({
      ...(newStop !== undefined && { stop_loss: String(newStop) }),
      ...(newTarget !== undefined && { take_profit: String(newTarget) }),
    });
  }, [newStop, newTarget, onPreview]);

  const change: ProtectionChange | null = newStop !== undefined
    ? { trade_id: trade.id, stop_loss: newStop, ...(newTarget !== undefined && { take_profit: newTarget }) }
    : newTarget !== undefined ? { trade_id: trade.id, take_profit: newTarget } : null;
  const canSave = !saving && !stopError && !targetError && change !== null;
  async function confirm() {
    if (!canSave || !change) return;
    setSaving(true);
    setFailure("");
    try {
      const error = await onSave(change);
      if (error) setFailure(error);
      else onDismiss();
    } catch {
      setFailure("Could not confirm this change. Check your open positions.");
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
        <DialogTitle className="sr-only">Modify {symbol} position</DialogTitle>
        <header title={"Order #" + trade.order_number}>
          <div className="order-header">
            <InstrumentIcon symbol={symbol} tab />
            <strong className="woxb-panel-title">{symbol}</strong>
            <span>{Number(trade.lots).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 5 })} lots</span>
          </div>
          <span className={`modify-pnl ${pnl.startsWith("-") ? "loss" : pnl.startsWith("+") ? "gain" : ""}`} title={estimated ? "Estimated from the latest quote" : undefined}>
            {pnl} {account.currency}
          </span>
          <Button variant="ghost" size="icon-xs" type="button" aria-label="Close position editor" disabled={saving} onClick={onDismiss}><X size={16} /></Button>
          <div className="modify-prices">
            <span><b data-side={side}>{side}</b> at {formatPrice(entry)}</span>
            <span>Current {formatPrice(current)}</span>
          </div>
        </header>
        <TabNav label="Position action" className="modify-modes" value="modify" tabs={[
          { value: "modify", label: "Modify" },
          { value: "partial", label: "Partial close", disabled: true, title: "Unavailable in WebTrader" },
          { value: "close", label: "Close by", disabled: true, title: "Unavailable in WebTrader" },
        ]} />
        <fieldset disabled={saving}>
          <ProtectionInput level="take_profit" order={order} />
          <ProtectionInput level="stop_loss" order={order} />
        </fieldset>
        {changedElsewhere && !saving
          ? <p role="alert">Position levels changed. Reopen the editor to review them.</p>
          : failure && <p role="alert">{failure}</p>}
        <ClientButton type="button" className="modify-confirm w-full" disabled={!canSave} loading={saving} loadingText="Modifying" onClick={confirm}>
          Modify position
        </ClientButton>
      </DialogContent>
    </Dialog>
  );
}
