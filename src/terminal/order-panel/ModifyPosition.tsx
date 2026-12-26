import { Dialog, DialogContent, DialogTitle } from "@/src/components/ui/dialog";
import { TabNav } from "@/src/components/ui/tabs";
import { OptionSelect } from "@/src/components/ui/option-select";
import { tradeSocketRequest } from "@/src/services/socket/trade/trade-request";
import { addToast } from "@/src/components/ui/toast";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/src/components/ui/button";
import { Button as ClientButton } from "@/src/components/ui/client-button";
import { X } from "lucide-react";
import type { CloseByTradeResponse } from "@/src/services/api/trade/trade.types";
import type { PartialCloseTradeResponse } from "@/src/services/api/trade/trade.types";
import type { ChangeProtection, ProtectionChange, Trade, TradeProtectionLevel } from "@/src/services/api/trade/trade.types";
import type { MarketQuotes } from "@/src/types/market";
import { InstrumentIcon } from "../topbar/components/InstrumentIcon";
import { positionMark } from "../positions/positionMark";
import ProtectionInput from "./ProtectionInput";
import NumberStepper from "./NumberStepper";
import { direction, protectionFormat, type ProtectionField } from "./useOrderDraft";
import { protectionEstimate, type EstimateAccount } from "./protectionEstimate";
import "./OrderPanel.css";
import "./ModifyPosition.css";

export type PositionEdit = { trade: Trade; level: TradeProtectionLevel; price?: number };

type PositionAction = "modify" | "partial" | "close";

const actionLabels = {
  modify: { button: "Modify position", loading: "Modifying" },
  partial: { button: "Partial close", loading: "Submitting partial close" },
  close: { button: "Close by", loading: "Closing by" },
};

type Props = {
  edit: PositionEdit;
  trade: Trade;
  positions: ReadonlyMap<string, Trade>;
  accountId: string;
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

export default function ModifyPosition({
  edit, trade, positions, accountId, symbol, quotes, account, onPreview, onSave, onDismiss,
}: Props) {
  const dialog = useRef<HTMLDivElement>(null);
  const closeSubmission = useRef<{ orderNumber: string; lots?: number; oppositeOrderNumber?: string; key: string } | null>(null);
  const [action, setAction] = useState<PositionAction>("modify");
  const [volume, setVolume] = useState("");
  const [oppositeOrder, setOppositeOrder] = useState("");
  const [fields, setFields] = useState(() => ({
    stop_loss: initialField(edit, "stop_loss"),
    take_profit: initialField(edit, "take_profit"),
  }));
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState("");
  const { pipSize, precision } = protectionFormat(symbol);
  const entry = Number(trade.open_price);
  const availableLots = Number(trade.lots);
  const lots = Number(volume);
  const validLots = Number.isFinite(lots) && lots > 0 && lots <= availableLots
    && Number(lots.toFixed(8)) === lots;
  const side = trade.type;
  const oppositePositions = action === "close"
    ? Array.from(positions.values()).filter(position =>
      position.order_number && position.order_number !== trade.order_number
      && (!position.account_id || position.account_id === accountId)
      && position.symbol === trade.symbol && position.type !== side
      && !position.close_time && Number(position.lots) > 0)
    : [];
  const opposite = oppositePositions.find(position => position.order_number === oppositeOrder);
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
      ...(action === "modify" && newStop !== undefined && { stop_loss: String(newStop) }),
      ...(action === "modify" && newTarget !== undefined && { take_profit: String(newTarget) }),
    });
  }, [action, newStop, newTarget, onPreview]);

  const change: ProtectionChange | null = newStop !== undefined
    ? { trade_id: trade.id, stop_loss: newStop, ...(newTarget !== undefined && { take_profit: newTarget }) }
    : newTarget !== undefined ? { trade_id: trade.id, take_profit: newTarget } : null;
  const canClose = Boolean(trade.order_number) && !trade.close_time
    && (!trade.account_id || trade.account_id === accountId);
  const canSave = !saving && (
    action === "modify" ? !stopError && !targetError && change !== null
      : canClose && (action === "partial" ? validLots : Boolean(opposite))
  );

  async function submitClose() {
    const order_number = trade.order_number;
    const oppositeOrderNumber = action === "close" ? opposite?.order_number : undefined;
    const quantity = action === "partial" ? lots : undefined;
    if (!oppositeOrderNumber && quantity === undefined) return "Select an opposite position.";

    const previous = closeSubmission.current;
    const key = previous?.orderNumber === order_number && previous.lots === quantity
      && previous.oppositeOrderNumber === oppositeOrderNumber ? previous.key : crypto.randomUUID();
    closeSubmission.current = { orderNumber: order_number, lots: quantity, oppositeOrderNumber, key };

    const result = quantity !== undefined
      ? await tradeSocketRequest<PartialCloseTradeResponse>("trade:partial-close-request", {
        order_number, lots: quantity, idempotency_key: key,
      })
      : await tradeSocketRequest<CloseByTradeResponse>("trade:close-by-request", {
        order_number, opposite_order_number: oppositeOrderNumber, idempotency_key: key,
      });

    if (!result.success) {
      const status = "statusCode" in result ? result.statusCode : undefined;
      if (typeof status === "number" && status && status < 500 && status !== 408 && status !== 409) {
        closeSubmission.current = null;
      }
      return result.message;
    }

    closeSubmission.current = null;
    if (result.data && "order_link_id" in result.data) {
      addToast({ type: "info", title: "Partial close accepted. Waiting for execution." });
    } else {
      addToast({ type: "success", title: result.message });
    }

    return null;
  }

  async function confirm() {
    if (!canSave) return;
    setSaving(true);
    setFailure("");
    try {
      const error = action === "modify" && change ? await onSave(change) : await submitClose();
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
        <TabNav<PositionAction> label="Position action" className="modify-modes" value={action}
          onChange={next => { setAction(next); setFailure(""); }} tabs={[
          { value: "modify", label: "Modify", disabled: saving },
          { value: "partial", label: "Partial close", disabled: saving || !canClose },
          { value: "close", label: "Close by", disabled: saving || !canClose },
        ]} />
        {action === "modify" && (
          <fieldset disabled={saving}>
            <ProtectionInput level="take_profit" order={order} />
            <ProtectionInput level="stop_loss" order={order} />
          </fieldset>
        )}
        {action === "partial" && (
          <fieldset disabled={saving}>
            <div>
              <label className="order-label" htmlFor="partial-close-lots">Lots to close</label>
              <NumberStepper
                id="partial-close-lots" label="Lots to close" increment={0.01}
                max={availableLots} value={volume} aria-invalid={Boolean(volume) && !validLots}
                onValueChange={value => { setVolume(value); setFailure(""); }}
              />
            </div>
            {volume && !validLots && (
              <p role="alert">Enter up to {trade.lots} lots with at most 8 decimal places.</p>
            )}
          </fieldset>
        )}
        {action === "close" && (
          oppositePositions.length ? (
            <fieldset disabled={saving}>
              <div>
                <div className="order-label">Opposite position</div>
                <OptionSelect
                  label="Opposite position" className="w-full" disabled={saving}
                  options={["", ...oppositePositions.map(position => position.order_number)]}
                  value={opposite?.order_number ?? ""}
                  format={orderNumber => {
                    const position = oppositePositions.find(item => item.order_number === orderNumber);
                    return position ? `#${orderNumber} · ${position.type} · ${Number(position.lots)} lots` : "Select a position";
                  }}
                  onChange={value => { setOppositeOrder(value); setFailure(""); }}
                />
              </div>
              {opposite && <p>{Math.min(availableLots, Number(opposite.lots))} lots will close on each position.</p>}
            </fieldset>
          ) : <p>No open opposite positions for {symbol}.</p>
        )}
        {action === "modify" && changedElsewhere && !saving
          ? <p role="alert">Position levels changed. Reopen the editor to review them.</p>
          : failure && <p role="alert">{failure}</p>}
        <ClientButton type="button" className="modify-confirm w-full" disabled={!canSave} loading={saving}
          loadingText={actionLabels[action].loading} onClick={confirm}>
          {actionLabels[action].button}
        </ClientButton>
      </DialogContent>
    </Dialog>
  );
}
