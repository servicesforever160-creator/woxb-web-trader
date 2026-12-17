import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { InfoTooltip } from "@/src/components/ui/info-tooltip";
import type { TradeProtectionLevel } from "@/src/services/api/trade/trade.types";
import NumberStepper from "./NumberStepper";

export type ProtectionUnit = "pips" | "price";

type ProtectionInputProps = {
  level: TradeProtectionLevel;
  label: string;
  unit: ProtectionUnit;
  onUnitChange: (unit: ProtectionUnit) => void;
  priceStep: number;
  defaultPrice: string;
};

export default function ProtectionInput({
  level, label, unit, onUnitChange, priceStep, defaultPrice,
}: ProtectionInputProps) {
  const [pips, setPips] = useState("");
  const [customPrice, setCustomPrice] = useState<string>();
  const [focusedPrice, setFocusedPrice] = useState<string>();
  const isPrice = unit === "price";

  return (
    <div className="order-protection">
      <div className="order-label">
        {label}
        <InfoTooltip content={`Enter ${label.toLowerCase()} as a price or a distance in pips. Leave blank to omit it.`} />
      </div>
      <NumberStepper
        name={isPrice ? level : level + "_pips"}
        label={label}
        increment={isPrice ? priceStep : 1}
        placeholder={isPrice && customPrice === undefined ? "Waiting for quote" : "Not set"}
        required={isPrice && customPrice === undefined}
        value={isPrice ? customPrice ?? focusedPrice ?? defaultPrice : pips}
        onFocus={() => {
          if (isPrice) setFocusedPrice(defaultPrice);
        }}
        onBlur={() => setFocusedPrice(undefined)}
        onValueChange={isPrice ? setCustomPrice : setPips}
        disableStep={isPrice && !customPrice && !defaultPrice}
      >
        <div className="order-unit">
          <select
            aria-label={label + " unit"}
            value={unit}
            onChange={(event) => {
              setCustomPrice(undefined);
              setFocusedPrice(undefined);
              onUnitChange(event.target.value === "price" ? "price" : "pips");
            }}
          >
            <option value="price">Price</option>
            <option value="pips">Pips</option>
          </select>
          <ChevronDown size={13} aria-hidden="true" />
        </div>
      </NumberStepper>
      {isPrice && customPrice !== undefined && (
        <button type="button" className="text-xs underline" onClick={() => setCustomPrice(undefined)}>
          Reset {label.toLowerCase()} to live price
        </button>
      )}
    </div>
  );
}
