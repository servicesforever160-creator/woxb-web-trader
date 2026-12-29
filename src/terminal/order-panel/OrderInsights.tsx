import { Slider } from "@/src/components/ui/data-table/number-slider";
import { InfoTooltip } from "@/src/components/ui/info-tooltip";
import { TabNav } from "@/src/components/ui/tabs";
import { TrendingDown, TrendingUp } from "lucide-react";
import { useId, useState } from "react";
import NumberStepper from "./NumberStepper";
import type { OrderDraft } from "./useOrderDraft";

export function RiskField({ order }: { order: OrderDraft }) {
  const { risk, setRisk, currency, riskError, volume } = order;
  const errorId = useId();
  const percent = risk.unit === "percent";
  return <div className="risk-field">
    <div className="order-label">
      <span className="order-unit-label">
        Risk per trade
        <InfoTooltip content="Enter an amount or a percentage of current equity. Volume rounds down to 0.01 lots using the stop loss distance. Fees and slippage can increase the loss." />
      </span>
      <TabNav label="Risk unit" className="order-unit-tabs" value={risk.unit}
        tabs={[
          { value: "amount", label: currency || "Amount" },
          { value: "percent", label: "% Equity" },
        ]}
        onChange={unit => {
          if (unit !== risk.unit) setRisk({ unit, value: "" });
        }} />
    </div>
    <NumberStepper label="Risk" name="risk" value={risk.value} placeholder={percent ? "Percentage" : "Enter amount"} required
      increment={percent ? 0.1 : 1} max={percent ? 100 : undefined} aria-invalid={!!riskError}
      aria-describedby={riskError ? errorId : undefined}
      onValueChange={value => setRisk({ ...risk, value })}>
      <span>{percent ? "%" : currency}</span>
    </NumberStepper>
    {riskError && <p id={errorId} role="alert">{riskError}</p>}
    <div className="risk-volume">
      Calculated volume
      <output aria-label="Calculated volume">{volume ? volume + " lots" : "—"}</output>
    </div>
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
  const sampleLabel = count ? `${count} bid move${count === 1 ? "" : "s"}` : "Bid moves";
  const hint = up === undefined ? "Waiting for bid changes."
    : `${sampleLabel} for this symbol. Down ${100 - up}%, up ${up}%.`;
  return <div className="bid-moves" title={hint} aria-label={hint} role="img">
    <span className="bid-down">
      <TrendingDown size={14} aria-hidden /> Down <strong>{up === undefined ? "—" : 100 - up + "%"}</strong>
    </span>
    <span className="woxb-metric-label">{sampleLabel}</span>
    <span className="bid-up">
      <strong>{up === undefined ? "—" : up + "%"}</strong> Up <TrendingUp size={14} aria-hidden />
    </span>
    <div className="bid-track">
      {up !== undefined && <i data-split={up > 0 && up < 100} style={{ width: 100 - up + "%" }} />}
    </div>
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
