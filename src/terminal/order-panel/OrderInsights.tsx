import { Slider } from "@/src/components/ui/data-table/number-slider";
import type { OrderDraft } from "./useOrderDraft";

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
