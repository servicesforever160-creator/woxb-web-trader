import { Button } from "@/src/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/src/components/ui/select";
import "./OrderPanel.css";
import { ChevronDown, X } from "lucide-react";
import { InstrumentIcon } from "../topbar/InstrumentIcon";
import HiddenAmount from "../HiddenAmount";
import { InfoTooltip } from "@/src/components/ui/info-tooltip";
import BuySellPanel from "./BuySellPanel";
import NumberStepper from "./NumberStepper";
import { orderPrices } from "./orderPrices";
import { useState } from "react";
import type { FormEvent } from "react";
import type { OpenTradeRequest } from "@/src/services/api/trade/trade.types";
import type { MarketQuote } from "@/src/types/market";
import { loadOpenTrade, readOpenTradeBody } from "../utils/openTradeSubmission";
import type { PendingOpenTrade } from "../utils/openTradeSubmission";
import ProtectionInput from "./ProtectionInput";
import { defaultVolume, type OrderDraft } from "./useOrderDraft";

import { orderForms } from "../settings/preferences";
import { usePreferences } from "../settings/useTerminalSettings";

function OrderFormSelect() {
  const { prefs: { form }, update } = usePreferences();

  return (
    <div className="order-form-picker">
      <Select value={form} onValueChange={(value) => { if (value) update({ form: value }); }}>
        <SelectTrigger type="button" aria-label="Order form">
          <SelectValue />
        </SelectTrigger>
        <SelectContent className="order-form-options" sideOffset={4}>
          {orderForms.map((label) => (
            <SelectItem key={label} value={label} className="data-[selected]:bg-muted! hover:bg-muted!">
              {label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {form !== orderForms[0] && (
        <p role="status">Preview only. Regular order controls remain active.</p>
      )}
    </div>
  );
}

type OrderPanelProps = {
  accountId?: string;
  symbol: string;
  displaySymbol: string;
  quote?: MarketQuote;
  order: OrderDraft;
  leverage?: string;
  hideBalance: boolean;
  busy: boolean;
  onHide: () => void;
  onOpen: (payload: OpenTradeRequest) => void;
  openPhase?: PendingOpenTrade["phase"];
  openFeedback?: { success: boolean; message: string };
  onRetryOpen: () => void;
};

function readOptionalLevel(values: FormData, name: string) {
  const value = values.get(name);
  return typeof value === "string" && value !== "" ? Number(value) : undefined;
}

function OriginalOrderStatus({ accountId }: { accountId?: string }) {
  const [order] = useState(() => {
    const saved = loadOpenTrade(accountId);
    return saved && readOpenTradeBody(saved.body);
  });

  return (
    <div className="order-unresolved" role="status">
      <strong>Trade outcome unknown</strong>
      {order && <p>{order.type} {order.symbol} · {order.lots} lots</p>}
      <p>New orders are paused. Retry uses the original order, including its original settings.</p>
    </div>
  );
}

export default function OrderPanel({
  accountId,
  symbol,
  displaySymbol,
  quote,
  order,
  leverage,
  hideBalance,
  busy,
  onHide,
  onOpen,
  openPhase,
  openFeedback,
  onRetryOpen,
}: OrderPanelProps) {
  const [validationError, setValidationError] = useState("");
  const { side: confirmationSide, volume, setVolume } = order;
  const stopLossUnit = order.stop_loss.unit;
  const takeProfitUnit = order.take_profit.unit;
  const prices = orderPrices(quote);
  const [base] = symbol.split("/");
  const executionPending = !!openPhase;
  const invalid = confirmationSide && (order.errorFor("stop_loss", confirmationSide) || order.errorFor("take_profit", confirmationSide));

  function submitTrade(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!accountId || !symbol || executionPending) return;

    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    if (!(submitter instanceof HTMLButtonElement)) return;

    const side = submitter.value;
    if (side !== "Buy" && side !== "Sell") return;
    if (side !== confirmationSide) return;

    const levelError = order.errorFor("stop_loss", side) || order.errorFor("take_profit", side);
    if (levelError) {
      setValidationError(levelError);
      return;
    }
    const values = new FormData(event.currentTarget);
    const lots = Number(values.get("lots"));
    const stopLoss = readOptionalLevel(values, stopLossUnit === "price" ? "stop_loss" : "stop_loss_pips");
    const takeProfit = readOptionalLevel(values, takeProfitUnit === "price" ? "take_profit" : "take_profit_pips");

    if (!Number.isFinite(lots) || lots <= 0 || [stopLoss, takeProfit].some(
      (price) => price !== undefined && (!Number.isFinite(price) || price <= 0),
    )) {
      setValidationError("Enter positive values for lots and any protection levels.");
      return;
    }

    setValidationError("");
    onOpen({
      account_id: accountId,
      symbol,
      type: side,
      lots,
      ...(stopLossUnit === "price" ? { stop_loss: stopLoss } : { stop_loss_pips: stopLoss }),
      ...(takeProfitUnit === "price" ? { take_profit: takeProfit } : { take_profit_pips: takeProfit }),
    });
  }

  return (
    <div className="order-bar-panel" data-untouched={!confirmationSide && Number(volume) === Number(defaultVolume)}>
      <form aria-label="Market trade" onSubmit={submitTrade}
        onKeyDown={(event) => {
          if (event.key === "Enter" && event.target instanceof HTMLInputElement) event.preventDefault();
        }}>
        <div className="order-header">
          {symbol && <InstrumentIcon symbol={symbol} tab />}
          <strong>{displaySymbol || "Order"}</strong>
          <button type="button" className="icon-button" aria-label="Hide order panel" onClick={onHide}><X size={16} /></button>
        </div>

        <OrderFormSelect />
        <fieldset disabled={executionPending || !accountId || !symbol}>
          <BuySellPanel prices={prices} selectedSide={confirmationSide}
            currency={symbol.split("/")[1]} onSelect={side => {
              setValidationError("");
              order.selectSide(side);
            }} />

          <div className="order-types" role="group" aria-label="Order type">
            <span aria-current="true">Market</span>
            <button type="button" disabled title="Pending orders are unavailable">Pending</button>
          </div>
          <div>
            <span className="order-label">Volume</span>
            <NumberStepper label="Volume (lots)" increment={0.01} name="lots" value={volume} onValueChange={setVolume} required>
              <span>Lots</span>
            </NumberStepper>
          </div>

          <ProtectionInput level="take_profit" order={order} />
          <ProtectionInput level="stop_loss" order={order} />

          <div className="order-actions">
            {confirmationSide ? (
              <>
                <Button variant="unstyled" type="submit" className="order-confirm" value={confirmationSide} disabled={busy || !!invalid}>
                  Confirm {confirmationSide} {volume || "—"} lots
                </Button>
                <Button variant="unstyled" type="button" className="order-cancel" onClick={() => { setValidationError(""); order.cancel(); }}>
                  Cancel
                </Button>
              </>
            ) : (
              <div className="order-direct">
                <Button variant="unstyled" type="button" className="order-confirm" value="Buy" disabled={busy}
                  onClick={() => order.selectSide("Buy")}>
                  Buy {base}
                </Button>
                <Button variant="unstyled" type="button" className="order-confirm" value="Sell" disabled={busy}
                  onClick={() => order.selectSide("Sell")}>
                  Sell {base}
                </Button>
              </div>
            )}
          </div>
        </fieldset>

        {!accountId && <p className="mt-2 text-sm">Start an account session to trade.</p>}
        {openPhase === "sending" && <p className="mt-2 text-sm" role="status">Submitting trade...</p>}
        {openPhase === "pending" && <p className="mt-2 text-sm" role="status">Pending execution</p>}
        {openPhase === "uncertain" && (
          <div className="mt-2 grid gap-2 text-sm">
            <OriginalOrderStatus accountId={accountId} />
            <Button type="button" variant="outline" size="sm" disabled={busy} onClick={onRetryOpen}>
              Retry original order
            </Button>
          </div>
        )}
        {validationError ? (
          <p className="mt-2 text-sm" role="alert">{validationError}</p>
        ) : openFeedback && (
          <p className="mt-2 text-sm" role={openFeedback.success ? "status" : "alert"}>
            {openFeedback.message}
          </p>
        )}
      </form>

      <div className="order-details">
        <dl>
          <dt>Fees</dt>
          <dd>— <InfoTooltip content="A fee estimate is unavailable for this order." /></dd>
          <dt>Leverage</dt>
          <dd>{hideBalance ? <HiddenAmount /> : leverage ?? "—"} <InfoTooltip content="Account leverage" /></dd>
          <dt>Margin</dt><dd title="Order margin estimate unavailable">—</dd>
        </dl>
        <details>
          <summary>More <ChevronDown size={12} aria-hidden="true" /></summary>
          <dl>
            <dt>Pip Value</dt><dd title="Pip value unavailable">—</dd>
            <dt>Spread</dt><dd>{prices.spread}</dd>
          </dl>
        </details>
      </div>
    </div>
  );
}
