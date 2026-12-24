import { Button } from "@/src/components/ui/button";
import { OptionSelect } from "@/src/components/ui/option-select";
import { InfoTooltip } from "@/src/components/ui/info-tooltip";
import type { TradeProtectionLevel } from "@/src/services/api/trade/trade.types";
import NumberStepper from "./NumberStepper";
import { direction, type OrderDraft } from "./useOrderDraft";

type ProtectionFields = Pick<OrderDraft, "side" | "entry" | "reference" | "pipSize" | "precision" |
  "take_profit" | "stop_loss" | "setLevel" | "errorFor" | "priceAt" | "estimate"> & {
    previewSide?: OrderDraft["previewSide"];
    orderType?: OrderDraft["orderType"];
    oneClick?: boolean;
    riskMode?: boolean;
  };

export default function ProtectionInput({ level, order }: { level: TradeProtectionLevel; order: ProtectionFields }) {
  const label = level === "take_profit" ? "Take Profit" : "Stop Loss";
  const required = order.riskMode && level === "stop_loss";
  const { reference, pipSize, precision } = order;
  const side = order.previewSide ?? order.side;
  const field = order[level];
  const isPrice = field.unit === "price";
  const error = side && order.errorFor(level, side);
  const estimate = order.estimate(level);
  const missingReference = !!field.value && (!side || order.entry === undefined);
  const canConvert = !isPrice || !field.value || !side || order.entry === undefined ||
    direction(side, level) * (Number(field.value) - order.entry) > 0;
  const convert = () => {
    const unit = isPrice ? "pips" : "price";
    let value = "";
    if (field.value) {
      if (!side || order.entry === undefined || error) return;
      const converted = isPrice
        ? direction(side, level) * (Number(field.value) - order.entry) / pipSize
        : order.priceAt(level, order.entry);
      if (!converted || converted <= 0) return;
      value = String(Number(converted.toFixed(8)));
    }
    order.setLevel(level, { unit, value });
  };

  return (
    <div className="order-protection">
      <div className="order-label">
        {label}
        <InfoTooltip content={required ? "Enter a stop price or distance in pips to calculate volume."
          : `Enter ${label.toLowerCase()} as a price or a distance in pips. Leave blank to omit it.`} />
      </div>
      <NumberStepper
        name={isPrice ? level : level + "_pips"}
        label={label}
        increment={isPrice ? pipSize : 1}
        placeholder="Not set"
        required={required}
        value={field.value}
        aria-invalid={!!error}
        stepBase={isPrice && reference ? Number(reference.toFixed(precision)) : 0}
        onValueChange={value => order.setLevel(level, { ...field, value })}
        disableStep={isPrice && !field.value && !reference}
      >
        {field.value && <Button variant="unstyled" type="button" aria-label={"Clear " + label} className="clear-level"
          onClick={() => order.setLevel(level, { ...field, value: "" })}>×</Button>}
        <div className="order-unit">
          <OptionSelect label={label + " unit"} options={["price", "pips"]} value={field.unit}
            format={unit => unit === "price" ? "Price" : "Pips"} onChange={convert}
            disabled={missingReference || !!error || !canConvert} />
        </div>
      </NumberStepper>
      {estimate && !error && (
        <div className="protection-estimate" title={estimate.hint} aria-label={label + " estimate"}>
          <span>{estimate.pips}</span>
          {estimate.amount && <span>{estimate.amount}</span>}
          {estimate.percent && <span>{estimate.percent}</span>}
        </div>
      )}
      {error && <p className="text-xs" role="alert">{error}</p>}
      {missingReference && !error && <p className="text-xs" role="status">
        {order.oneClick ? "Clear the value to change units."
          : !side ? "Select Buy or Sell to convert units."
          : order.orderType === "pending" ? "Enter an entry price to convert units."
          : "Waiting for a quote to convert units."}
      </p>}
    </div>
  );
}
