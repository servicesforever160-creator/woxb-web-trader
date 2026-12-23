import { Slider } from "@/src/components/ui/data-table/number-slider";
import { InfoTooltip } from "@/src/components/ui/info-tooltip";
import { OptionSelect } from "@/src/components/ui/option-select";
import { useState } from "react";
import NumberStepper from "./NumberStepper";
import type { OrderDraft } from "./useOrderDraft";

export function RiskField({ order }: { order: OrderDraft }) {
  const { risk, setRisk, currency, riskError } = order;
  const percent = risk.unit === "percent";
  return <div>
    <div className="order-label">
      Risk
      <InfoTooltip content="Enter an amount or a percentage of current equity. Volume rounds down to 0.01 lots using the stop loss distance. Fees and slippage can increase the loss." />
    </div>
    <NumberStepper label="Risk" name="risk" value={risk.value} placeholder="Not set" required
      increment={percent ? 0.1 : 1} max={percent ? 100 : undefined} aria-invalid={!!riskError}
      onValueChange={value => setRisk({ ...risk, value })}>
      <div className="order-unit">
        <OptionSelect label="Risk unit" options={["amount", "percent"] as const} value={risk.unit}
          format={unit => unit === "amount" ? currency || "Amount" : "% Equity"}
          onChange={unit => setRisk({ unit, value: "" })} />
      </div>
    </NumberStepper>
    {riskError && <p role="alert">{riskError}</p>}
  </div>;
}

// The quote feed provides bid changes, not broker-wide buy/sell volumes.
export function BidMoves({ bid: price }: { bid?: number }) {
  const bid = price && Number.isFinite(price) && price > 0 ? price : undefined;
  const [sample, setSample] = useState({ bid, moves: [] as boolean[] });
  if (sample.bid !== bid) {
    const moves = bid && sample.bid ? [...sample.moves.slice(-49), bid > sample.bid] : [];
    setSample({ bid, moves });
  }
  const count = sample.moves.length;
  const up = count ? Math.round(100 * sample.moves.filter(Boolean).length / count) : undefined;
  const hint = count ? `Share of upward and downward moves across the last ${count} bid changes for this symbol.`
    : "Waiting for bid changes.";
  return <div className="bid-moves" title={hint} aria-label={hint} role="img">
    <span>Down {up === undefined ? "—" : 100 - up + "%"}</span>
    <div>{up !== undefined && <i style={{ width: 100 - up + "%" }} />}</div>
    <span>{up === undefined ? "—" : up + "%"} Up</span>
  </div>;
}

export function VolumeSlider({ order, disabled }: { order: OrderDraft; disabled: boolean }) {
  const lots = Number(order.volume);
  const inRange = lots >= 0.01 && lots <= 1 && Math.abs(lots * 100 - Math.round(lots * 100)) < 1e-8;
  return <div className="lot-slider">
    <Slider label="Quick volume in lots" min={0.01} max={1} step={0.01} disabled={disabled}
      value={inRange ? lots : 0.01} valueText={inRange ? order.volume + " lots" : "Custom volume"}
      onChange={value => order.setVolume(value.toFixed(2))} />
    <div><span>0.01</span><span>{inRange ? "0.50" : "Custom volume"}</span><span>1.00</span></div>
  </div>;
}

export function RiskReward({ order }: { order: OrderDraft }) {
  const { entry, side } = order;
  if (!side || !entry || order.errorFor("stop_loss", side) || order.errorFor("take_profit", side)) return null;
  const sl = order.priceAt("stop_loss", entry);
  const tp = order.priceAt("take_profit", entry);
  if (!sl || !tp || sl === entry || tp === entry || sl <= 0 || tp <= 0) return null;
  const ratio = Math.abs((tp - entry) / (sl - entry));
  return <div className="risk-reward" title="Price distances from entry to stop loss and take profit">
    <div>Risk / reward <strong>1 : {ratio < 0.01 ? "<0.01" : ratio.toFixed(2)}</strong></div>
    <span><i style={{ width: 100 / (1 + ratio) + "%" }} /></span>
  </div>;
}
