import { TabNav } from "@/src/components/ui/tabs";
import { Badge } from "@/src/components/ui/badge";
import { Button } from "@/src/components/ui/button";
import { OptionSelect } from "@/src/components/ui/option-select";
import "./OrderPanel.css";
import { ChevronDown, Clock3, X } from "lucide-react";
import { InstrumentIcon } from "../topbar/components/InstrumentIcon";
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
  uncertainSubmissions: PendingOpenTrade[];
  pendingCount: number;
  openFeedback?: { success: boolean; message: string };
  onRetryOpen: (key: string) => void;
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
      {order && <p>{order.type} {order.symbol} · {order.lots} lots
        {order.order_type === "pending" && ` · ${order.pending_type} @ ${order.entry_price}`}
      </p>}
      <p>Retry uses the original order, including its original settings.</p>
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
  uncertainSubmissions,
  pendingCount,
  openFeedback,
  onRetryOpen,
}: OrderPanelProps) {
  const [validationError, setValidationError] = useState("");
  const [dismissedFeedback, setDismissedFeedback] = useState<OrderPanelProps["openFeedback"]>();
  const { side: confirmationSide, volume, setVolume } = order;
  const isPending = order.orderType === "pending";
  const { pendingLabel } = order;
  const stopLossUnit = order.stop_loss.unit;
  const takeProfitUnit = order.take_profit.unit;
  const prices = orderPrices(quote);
  const [base] = symbol.split("/");
  const controlsDisabled = !!activeSubmission || !accountId || !symbol;
  const invalidEntry = isPending && (!supportsPendingOrders || !order.pendingType || !!order.entryError);
  const invalid = invalidEntry || (confirmationSide &&
    (order.errorFor("stop_loss", confirmationSide) || order.errorFor("take_profit", confirmationSide)));

  function clearFeedback() {
    setValidationError("");
    setDismissedFeedback(openFeedback);
  }

  function submitTrade(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!accountId || !symbol || activeSubmission || busy) return;

    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    if (!(submitter instanceof HTMLButtonElement)) return;

    const side = submitter.value;
    if (side !== "Buy" && side !== "Sell") return;
    if (side !== confirmationSide) return;
    if (invalidEntry) return;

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
    const request = {
      account_id: accountId,
      symbol,
      type: side,
      lots,
      ...(stopLossUnit === "price" ? { stop_loss: stopLoss } : { stop_loss_pips: stopLoss }),
      ...(takeProfitUnit === "price" ? { take_profit: takeProfit } : { take_profit_pips: takeProfit }),
    } satisfies OpenTradeRequest;
    if (isPending) {
      if (order.entry === undefined || !order.pendingType) return;
      // When display pips differ from the terminal convention, submit the exact preview prices.
      const pending = { order_type: "pending", pending_type: order.pendingType, entry_price: order.entry } as const;
      if (order.useAbsoluteProtection) {
        onOpen({ account_id: accountId, symbol, type: side, lots, ...pending,
          stop_loss: order.priceAt("stop_loss", order.entry), take_profit: order.priceAt("take_profit", order.entry) });
      } else {
        onOpen({ ...request, ...pending });
      }
    } else {
      onOpen({ ...request, order_type: "market" });
    }
  }

  const estimate = isPending && !hideBalance ? order.costs(leverage) : undefined;

  return (
    <div className="order-bar-panel" data-untouched={!isPending && !confirmationSide && Number(volume) === Number(defaultVolume)}>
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
        <fieldset disabled={controlsDisabled} onChange={clearFeedback}>
          <BuySellPanel prices={prices} selectedSide={confirmationSide}
            currency={symbol.split("/")[1]} onSelect={side => {
              clearFeedback();
              order.selectSide(side);
            }} />

          <TabNav label="Order type" className="order-types" value={order.orderType} onChange={(type) => {
            clearFeedback();
            order.setOrderType(type);
          }} tabs={[
            { value: "market", label: "Market" },
            { value: "pending", label: "Pending", disabled: !supportsPendingOrders },
          ]} />
          {isPending && (
            <div className="pending-entry">
              <div className="order-label">
                Open price
                <InfoTooltip content="Buy below the ask or sell above the bid for a Limit order. The opposite prices create a Stop order." />
              </div>
              <NumberStepper label="Open price" name="entry_price" increment={order.pipSize} value={order.entryPrice}
                stepBase={order.entryStepBase} disableStep={!order.entryPrice && !order.entryStepBase}
                placeholder="Enter price" aria-invalid={!!order.entryError} aria-describedby="pending-entry-hint"
                onValueChange={order.setEntryPrice} required>
                {pendingLabel && <span className="pending-kind" role="status">{pendingLabel}</span>}
              </NumberStepper>
              <p id="pending-entry-hint" role={order.entryError ? "alert" : undefined}>
                {order.entryError || order.entryHint}
              </p>
            </div>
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
          {confirmationSide ? (
            <div className="order-actions">
              <Button key={isPending ? pendingLabel : "market"} variant="secondary" type="submit" className="order-confirm" value={confirmationSide} disabled={busy || !!invalid}>
                Confirm {confirmationSide}{isPending ? " " + (pendingLabel || "Pending") : ""} {volume || "—"} lots
              </Button>
              <Button variant="outline" type="button" onClick={() => { clearFeedback(); order.cancel(); }}>
                Cancel
              </Button>
            </div>
          ) : !isPending && (
            <div className="order-actions">
              <div className="order-direct">
                <Button variant="secondary" type="button" className="order-confirm" value="Buy" disabled={busy}
                  onClick={() => { clearFeedback(); order.selectSide("Buy"); }}>
                  Buy {base}
                </Button>
                <Button variant="secondary" type="button" className="order-confirm" value="Sell" disabled={busy}
                  onClick={() => { clearFeedback(); order.selectSide("Sell"); }}>
                  Sell {base}
                </Button>
              </div>
            </div>
          )}
        </fieldset>

        {!accountId && <p className="mt-2 text-sm">Start an account session to trade.</p>}
        {activeSubmission?.phase === "sending" && <p className="mt-2 text-sm" role="status">Submitting trade...</p>}
        {pendingCount > 0 && (
          <p className="order-pending-status" role="status">
            <Clock3 size={14} aria-hidden /> Pending execution
            <Badge variant="secondary">{pendingCount}</Badge>
          </p>
        )}
        {uncertainSubmissions.map(submission => (
          <div key={submission.key} className="mt-2 grid gap-2 text-sm">
            <OriginalOrderStatus submission={submission} />
            <Button type="button" variant="outline" size="sm" disabled={busy} onClick={() => onRetryOpen(submission.key)}>
              Retry original order
            </Button>
          </div>
        ))}
        {validationError ? (
          <p className="mt-2 text-sm" role="alert">{validationError}</p>
        ) : openFeedback && openFeedback !== dismissedFeedback && (
          <p className="mt-2 text-sm" role={openFeedback.success ? "status" : "alert"}>
            {openFeedback.message}
          </p>
        )}
      </form>

      <details className="order-details" key={order.orderType}>
        <summary>Order details <ChevronDown size={14} aria-hidden /></summary>
        <dl>
          <dt>{isPending ? "Spread cost" : "Fees"}</dt>
          <dd>{estimate?.spread ?? "—"} <InfoTooltip content={isPending
            ? "Estimated from the current spread. Execution prices and commission may vary."
            : "A fee estimate is unavailable for this order."} /></dd>
          <dt>Leverage</dt>
          <dd>{hideBalance ? <HiddenAmount /> : leverage ?? "—"} <InfoTooltip content="Account leverage" /></dd>
          <dt>Margin</dt><dd title={estimate?.margin ? "Estimated using account leverage. Instrument rules may differ."
            : "Order margin estimate unavailable"}>{estimate?.margin ?? "—"}</dd>
          <dt>Pip Value</dt><dd title="Pip value unavailable">—</dd>
          <dt>Spread</dt><dd>{prices.spread}</dd>
        </dl>
      </details>
    </div>
  );
}
