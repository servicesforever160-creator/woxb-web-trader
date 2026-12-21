import { TabNav } from "@/src/components/ui/tabs";
import { Button } from "@/src/components/ui/button";
import { OptionSelect } from "@/src/components/ui/option-select";
import "./OrderPanel.css";
import { ChevronDown, X } from "lucide-react";
import { InstrumentIcon } from "../topbar/InstrumentIcon";
import HiddenAmount from "../HiddenAmount";
import { InfoTooltip } from "@/src/components/ui/info-tooltip";
import { RiskReward, VolumeSlider } from "./OrderInsights";
import BuySellPanel from "./BuySellPanel";
import NumberStepper from "./NumberStepper";
import { orderPrices } from "./orderPrices";
import { useState } from "react";
import type { FormEvent } from "react";
import type { OpenTradeRequest } from "@/src/services/api/trade/trade.types";
import type { MarketQuote } from "@/src/types/market";
import { readOpenTradeBody } from "../utils/openTradeSubmission";
import type { PendingOpenTrade } from "../utils/openTradeSubmission";
import ProtectionInput from "./ProtectionInput";
import { defaultVolume, type OrderDraft } from "./useOrderDraft";

import { orderForms } from "../settings/preferences";
import { usePreferences } from "../settings/useTerminalSettings";

function OrderFormSelect() {
  const { prefs: { form }, update } = usePreferences();

  return (
    <div className="order-form-picker">
      <OptionSelect label="Order form" options={orderForms} value={form} onChange={form => update({ form })} />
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
  supportsPendingOrders: boolean;
  onHide: () => void;
  onOpen: (payload: OpenTradeRequest) => void;
  activeSubmission?: PendingOpenTrade;
  pendingCount: number;
  openFeedback?: { success: boolean; message: string };
  onRetryOpen: () => void;
};

function readOptionalLevel(values: FormData, name: string) {
  const value = values.get(name);
  return typeof value === "string" && value !== "" ? Number(value) : undefined;
}

function OriginalOrderStatus({ submission }: { submission: PendingOpenTrade }) {
  const order = readOpenTradeBody(submission.body);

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
  supportsPendingOrders,
  onHide,
  onOpen,
  activeSubmission,
  pendingCount,
  openFeedback,
  onRetryOpen,
}: OrderPanelProps) {
  const [validationError, setValidationError] = useState("");
  const { side: confirmationSide, volume, setVolume } = order;
  const isPending = order.orderType === "pending";
  const stopLossUnit = order.stop_loss.unit;
  const takeProfitUnit = order.take_profit.unit;
  const prices = orderPrices(quote);
  const [base] = symbol.split("/");
  const controlsDisabled = !!activeSubmission || !accountId || !symbol;
  const invalid = confirmationSide && (order.errorFor("stop_loss", confirmationSide) || order.errorFor("take_profit", confirmationSide));

  function submitTrade(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!accountId || !symbol || activeSubmission || busy) return;

    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    if (!(submitter instanceof HTMLButtonElement)) return;

    const side = submitter.value;
    if (side !== "Buy" && side !== "Sell") return;
    if (side !== confirmationSide) return;
    if (isPending && (!supportsPendingOrders || order.entry === undefined)) {
      setValidationError("Enter a positive pending order entry price.");
      return;
    }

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
      ...(isPending && order.entry !== undefined
        ? { order_type: "pending", pending_type: order.pendingType, entry_price: order.entry }
        : { order_type: "market" }),
      ...(stopLossUnit === "price" ? { stop_loss: stopLoss } : { stop_loss_pips: stopLoss }),
      ...(takeProfitUnit === "price" ? { take_profit: takeProfit } : { take_profit_pips: takeProfit }),
    });
  }

  return (
    <div className="order-bar-panel" data-untouched={!confirmationSide && Number(volume) === Number(defaultVolume)}>
      <form aria-label="Trade order" onSubmit={submitTrade}
        onKeyDown={(event) => {
          if (event.key === "Enter" && event.target instanceof HTMLInputElement) event.preventDefault();
        }}>
        <div className="order-header">
          {symbol && <InstrumentIcon symbol={symbol} tab />}
          <strong className="woxb-panel-title">{displaySymbol || "Order"}</strong>
          <Button variant="ghost" size="icon-sm" type="button" className="icon-button" aria-label="Hide order panel" onClick={onHide}><X size={16} /></Button>
        </div>

        <OrderFormSelect />
        <fieldset disabled={controlsDisabled}>
          <BuySellPanel prices={prices} selectedSide={confirmationSide}
            currency={symbol.split("/")[1]} onSelect={side => {
              setValidationError("");
              order.selectSide(side);
            }} />

          <TabNav label="Order type" className="order-types" value={order.orderType} onChange={(type) => {
            setValidationError("");
            order.setOrderType(type);
          }} tabs={[
            { value: "market", label: "Market" },
            { value: "pending", label: "Pending", disabled: !supportsPendingOrders },
          ]} />
          {isPending && (
            <>
              <div className="order-form-picker">
                <span className="order-label">Pending order type</span>
                <OptionSelect label="Pending order type" options={["limit", "stop"]} value={order.pendingType}
                  onChange={order.setPendingType} format={(type) => type === "limit" ? "Limit" : "Stop"} />
              </div>
              <div>
                <span className="order-label">Entry price</span>
                <NumberStepper label="Entry price" increment={order.pipSize} value={order.entryPrice}
                  onValueChange={order.setEntryPrice} required />
              </div>
            </>
          )}
          <div>
            <span className="order-label">Volume</span>
            <NumberStepper label="Volume (lots)" increment={0.01} name="lots" value={volume} onValueChange={setVolume} required>
              <span>Lots</span>
            </NumberStepper>
            <VolumeSlider disabled={controlsDisabled} order={order} />
          </div>

          <ProtectionInput level="take_profit" order={order} />
          <ProtectionInput level="stop_loss" order={order} />

          <RiskReward order={order} />
          <div className="order-actions">
            {confirmationSide ? (
              <>
                <Button variant="secondary" type="submit" className="order-confirm" value={confirmationSide} disabled={busy || !!invalid}>
                  Confirm {confirmationSide} {volume || "—"} lots
                </Button>
                <Button variant="outline" type="button" onClick={() => { setValidationError(""); order.cancel(); }}>
                  Cancel
                </Button>
              </>
            ) : (
              <div className="order-direct">
                <Button variant="secondary" type="button" className="order-confirm" value="Buy" disabled={busy}
                  onClick={() => order.selectSide("Buy")}>
                  Buy {base}
                </Button>
                <Button variant="secondary" type="button" className="order-confirm" value="Sell" disabled={busy}
                  onClick={() => order.selectSide("Sell")}>
                  Sell {base}
                </Button>
              </div>
            )}
          </div>
        </fieldset>

        {!accountId && <p className="mt-2 text-sm">Start an account session to trade.</p>}
        {activeSubmission?.phase === "sending" && <p className="mt-2 text-sm" role="status">Submitting trade...</p>}
        {pendingCount > 0 && <p className="mt-2 text-sm" role="status">Pending execution ({pendingCount})</p>}
        {activeSubmission?.phase === "uncertain" && (
          <div className="mt-2 grid gap-2 text-sm">
            <OriginalOrderStatus submission={activeSubmission} />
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

      <details className="order-details">
        <summary>Order details <ChevronDown size={14} aria-hidden /></summary>
        <dl>
          <dt>Fees</dt>
          <dd>— <InfoTooltip content="A fee estimate is unavailable for this order." /></dd>
          <dt>Leverage</dt>
          <dd>{hideBalance ? <HiddenAmount /> : leverage ?? "—"} <InfoTooltip content="Account leverage" /></dd>
          <dt>Margin</dt><dd title="Order margin estimate unavailable">—</dd>
          <dt>Pip Value</dt><dd title="Pip value unavailable">—</dd>
          <dt>Spread</dt><dd>{prices.spread}</dd>
        </dl>
      </details>
    </div>
  );
}
