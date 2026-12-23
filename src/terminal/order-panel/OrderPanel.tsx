import { TabNav } from "@/src/components/ui/tabs";
import { Badge } from "@/src/components/ui/badge";
import { Button } from "@/src/components/ui/button";
import { OptionSelect } from "@/src/components/ui/option-select";
import "./OrderPanel.css";
import { ChevronDown, Clock3, X } from "lucide-react";
import { InstrumentIcon } from "../topbar/components/InstrumentIcon";
import HiddenAmount from "../HiddenAmount";
import { InfoTooltip } from "@/src/components/ui/info-tooltip";
import { BidMoves, RiskField, RiskReward, VolumeSlider } from "./OrderInsights";
import BuySellPanel from "./BuySellPanel";
import NumberStepper from "./NumberStepper";
import { orderPrices } from "./orderPrices";
import { useState } from "react";
import type { FormEvent } from "react";
import type { OpenTradeRequest, TradeSide } from "@/src/services/api/trade/trade.types";
import type { MarketQuote } from "@/src/types/market";
import { readOpenTradeBody } from "../utils/openTradeSubmission";
import type { PendingOpenTrade } from "../utils/openTradeSubmission";
import ProtectionInput from "./ProtectionInput";
import { defaultVolume, type OrderDraft } from "./useOrderDraft";

import { oneClickHint, orderForms } from "../settings/preferences";
import { usePreferences } from "../settings/useTerminalSettings";

function OrderFormSelect() {
  const { prefs: { form }, update } = usePreferences();

  return (
    <div className="order-form-picker">
      <OptionSelect label="Order form" options={orderForms} value={form} onChange={form => update({ form })} />
      {form === "One-click form" && <p role="status">{oneClickHint}</p>}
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
  const { side: confirmationSide, volume, setVolume, oneClick, riskMode } = order;
  const compact = oneClick || riskMode;
  const isPending = order.orderType === "pending";
  const { pendingLabel } = order;
  const stopLossUnit = order.stop_loss.unit;
  const takeProfitUnit = order.take_profit.unit;
  const prices = orderPrices(quote, compact ? order.precision : undefined);
  const [base] = symbol.split("/");
  const controlsDisabled = !!activeSubmission || !accountId || !symbol;
  const invalidEntry = isPending && (!supportsPendingOrders || !order.pendingType || !!order.entryError);
  const invalid = invalidEntry || (riskMode && !volume) || (confirmationSide &&
    (order.errorFor("stop_loss", confirmationSide) || order.errorFor("take_profit", confirmationSide)));
  const riskPrompt = !confirmationSide ? "Select Buy or Sell"
    : !order.stop_loss.value && !order.risk.value ? "Set SL and Risk"
    : !order.stop_loss.value ? "Set Stop Loss"
    : !order.risk.value ? "Set Risk"
    : invalidEntry ? "Check open price"
    : !order.entry ? "Waiting for price" : "Check risk and stop loss";

  function clearFeedback() {
    setValidationError("");
    setDismissedFeedback(openFeedback);
  }

  function sideButtonProps(side: TradeSide) {
    if (oneClick) {
      return { type: "submit" as const, value: side, disabled: busy || invalidEntry || !order.canSubmitSide(side) };
    }
    return {
      type: "button" as const, value: side, disabled: busy, "aria-pressed": confirmationSide === side,
      onClick: () => { clearFeedback(); order.selectSide(side); },
    };
  }

  function submitTrade(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!accountId || !symbol || activeSubmission || busy) return;

    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    if (!(submitter instanceof HTMLButtonElement)) return;

    const side = submitter.value;
    if (side !== "Buy" && side !== "Sell") return;
    if (oneClick ? !order.canSubmitSide(side) : side !== confirmationSide) return;
    if (invalidEntry) return;

    const levelError = order.errorFor("stop_loss", side) || order.errorFor("take_profit", side);
    if (levelError) {
      setValidationError(levelError);
      return;
    }
    const values = new FormData(event.currentTarget);
    const lots = riskMode ? Number(volume) : Number(values.get("lots"));
    const stopLoss = readOptionalLevel(values, stopLossUnit === "price" ? "stop_loss" : "stop_loss_pips");
    const takeProfit = readOptionalLevel(values, takeProfitUnit === "price" ? "take_profit" : "take_profit_pips");
    if (riskMode && (invalid || stopLoss === undefined || stopLoss !== Number(order.stop_loss.value))) return;

    if (!Number.isFinite(lots) || lots <= 0 || [stopLoss, takeProfit].some(
      (price) => price !== undefined && (!Number.isFinite(price) || price <= 0),
    )) {
      setValidationError("Enter positive values for lots and any protection levels.");
      return;
    }

    clearFeedback();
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
          stop_loss: order.priceAt("stop_loss", order.entry, side), take_profit: order.priceAt("take_profit", order.entry, side) });
      } else {
        onOpen({ ...request, ...pending });
      }
    } else {
      onOpen({ ...request, order_type: "market" });
    }
  }

  const estimate = (isPending || compact) && !hideBalance ? order.costs(leverage) : undefined;
  const quotes = <BuySellPanel prices={prices} selectedSide={confirmationSide} currency={symbol.split("/")[1]}
    compact={compact} limit={oneClick && isPending} buttonProps={sideButtonProps} />;
  const protection = <>
    <ProtectionInput level="take_profit" order={order} />
    <ProtectionInput level="stop_loss" order={order} />
  </>;
  const levels = [order.take_profit, order.stop_loss].map((field, i) =>
    field.value && `${i === 0 ? "TP" : "SL"} ${field.value}${field.unit === "pips" ? " pips" : ""}`
  ).filter(Boolean).join(" · ");
  const costs = <>
    <dt>{compact ? "Fees (spread)" : isPending ? "Spread cost" : "Fees"}</dt>
    <dd>{estimate?.spread ?? "—"} <InfoTooltip content={compact || isPending
      ? "Estimated spread cost only. Commission and execution prices may vary."
      : "A fee estimate is unavailable for this order."} /></dd>
    <dt>Leverage</dt>
    <dd>{hideBalance ? <HiddenAmount /> : leverage ?? "—"} <InfoTooltip content="Account leverage" /></dd>
    <dt>Margin</dt><dd title={estimate?.margin ? "Estimated using account leverage. Instrument rules may differ."
      : "Order margin estimate unavailable"}>{estimate?.margin ?? "—"}</dd>
  </>;

  return (
    <div className="order-bar-panel" data-compact-order={compact} data-risk={riskMode}
      data-untouched={!compact && !isPending && !confirmationSide && Number(volume) === Number(defaultVolume)}>
      <form aria-label="Trade order" onSubmit={submitTrade}
        onKeyDown={(event) => {
          if (event.key === "Enter" && (event.target instanceof HTMLInputElement || (oneClick && event.repeat))) {
            event.preventDefault();
          }
        }}>
        <div className="order-header">
          {symbol && <InstrumentIcon symbol={symbol} tab />}
          <strong className="woxb-panel-title">{displaySymbol || "Order"}</strong>
          <Button variant="ghost" size="icon-sm" type="button" className="icon-button" aria-label="Hide order panel" onClick={onHide}><X size={16} /></Button>
        </div>

        <OrderFormSelect />
        <fieldset disabled={controlsDisabled} onChange={clearFeedback}>
          {!oneClick && quotes}
          {riskMode && <BidMoves key={symbol} bid={quote?.bid?.price} />}

          <TabNav label="Order type" className="order-types" value={order.orderType} onChange={(type) => {
            clearFeedback();
            order.setOrderType(type);
          }} tabs={[
            { value: "market", label: "Market" },
            { value: "pending", label: oneClick ? "Limit" : "Pending", disabled: !supportsPendingOrders },
          ]} />
          {isPending && (
            <div className="pending-entry">
              <div className="order-label">
                {oneClick ? "Limit price" : "Open price"}
                <InfoTooltip content={oneClick ? "Only limit orders are available here. Use the regular form for stop orders."
                  : "Buy below the ask or sell above the bid for a Limit order. The opposite prices create a Stop order."} />
              </div>
              <NumberStepper label={oneClick ? "Limit price" : "Open price"} name="entry_price" increment={order.pipSize} value={order.entryPrice}
                stepBase={order.entryStepBase} disableStep={!order.entryPrice && !order.entryStepBase}
                placeholder="Enter price" aria-invalid={!!order.entryError} aria-describedby="pending-entry-hint"
                onValueChange={order.setEntryPrice} required>
                {!oneClick && pendingLabel && <span className="pending-kind" role="status">{pendingLabel}</span>}
              </NumberStepper>
              <p id="pending-entry-hint" role={order.entryError ? "alert" : undefined}>
                {order.entryError || order.entryHint}
              </p>
            </div>
          )}
          {riskMode ? <RiskField order={order} /> : <div>
            <span className="order-label">Volume</span>
            <NumberStepper label="Volume (lots)" increment={0.01} name="lots" value={volume} onValueChange={setVolume} required>
              <span>Lots</span>
            </NumberStepper>
            {!oneClick && <VolumeSlider disabled={controlsDisabled} order={order} />}
          </div>}

          {oneClick ? <>
            {quotes}
            <div className="quick-order-info">
              <BidMoves key={symbol} bid={quote?.bid?.price} />
              <dl>{costs}</dl>
              <details className="quick-order-more">
                <summary>More <ChevronDown size={13} aria-hidden />{levels && <span>{levels}</span>}</summary>
                {protection}
              </details>
            </div>
          </> : riskMode ? <>
            <ProtectionInput level="stop_loss" order={order} />
            <ProtectionInput level="take_profit" order={order} />
            <RiskReward order={order} />
          </> : <>
            {protection}
            <RiskReward order={order} />
          </>}
          {confirmationSide || riskMode ? (
            <div className="order-actions">
              {riskMode && !volume ? <Button variant="outline" type="button" disabled>{riskPrompt}</Button> :
              <Button key={isPending ? pendingLabel : "market"} variant="secondary" type="submit" className="order-confirm" value={confirmationSide} disabled={busy || !!invalid}>
                Confirm {confirmationSide}{isPending ? " " + (pendingLabel || "Pending") : ""} {volume || "—"} lots
              </Button>}
              <Button variant="outline" type="button" onClick={() => { clearFeedback(); order.cancel(); }}>
                Cancel
              </Button>
            </div>
          ) : !oneClick && !isPending && (
            <div className="order-actions">
              <div className="order-direct">
                {(["Buy", "Sell"] as const).map(side => (
                  <Button key={side} variant="secondary" className="order-confirm" {...sideButtonProps(side)}>
                    {side} {base}
                  </Button>
                ))}
              </div>
            </div>
          )}
          {riskMode && <div className="quick-order-info">
            <dl>{costs}</dl>
            <details className="quick-order-more">
              <summary>More <ChevronDown size={13} aria-hidden /></summary>
              <dl>
                <dt>Volume</dt><dd>{volume ? volume + " lots" : "—"}</dd>
                <dt>Entry</dt><dd>{confirmationSide ? order.entry ?? "—" : "—"}</dd>
                <dt>Spread</dt><dd>{prices.spread}</dd>
              </dl>
              <p>Estimated loss excludes fees and slippage.</p>
            </details>
          </div>}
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

      {!compact && <details className="order-details" key={order.orderType}>
        <summary>Order details <ChevronDown size={14} aria-hidden /></summary>
        <dl>
          {costs}
          <dt>Pip Value</dt><dd title="Pip value unavailable">—</dd>
          <dt>Spread</dt><dd>{prices.spread}</dd>
        </dl>
      </details>}
    </div>
  );
}
