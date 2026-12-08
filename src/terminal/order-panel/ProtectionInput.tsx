import { useState } from "react";
import type { TradeProtectionLevel } from "@/src/services/api/trade/trade.types";

export type ProtectionUnit = "pips" | "price";

type ProtectionInputProps = {
  level: TradeProtectionLevel;
  label: string;
  unit: ProtectionUnit;
  onUnitChange: (unit: ProtectionUnit) => void;
  defaultPrice: string;
};

export default function ProtectionInput({
  level,
  label,
  unit,
  onUnitChange,
  defaultPrice,
}: ProtectionInputProps) {
  const [pips, setPips] = useState("");
  const [customPrice, setCustomPrice] = useState<string>();
  const [focusedPrice, setFocusedPrice] = useState<string>();
  const isPrice = unit === "price";

  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2 text-sm">
      <label className="min-w-0">
        <span className="mb-1 block">{label}</span>
        <input
          className="field-box w-full rounded-lg px-3 py-2"
          name={isPrice ? level : `${level}_pips`}
          type="number"
          inputMode="decimal"
          min="0.00000001"
          step="any"
          placeholder={isPrice && customPrice === undefined ? "Waiting for quote" : "Optional"}
          required={isPrice && customPrice === undefined}
          value={isPrice ? customPrice ?? focusedPrice ?? defaultPrice : pips}
          onFocus={() => {
            if (isPrice) setFocusedPrice(defaultPrice);
          }}
          onBlur={() => setFocusedPrice(undefined)}
          onChange={(event) => {
            if (isPrice) setCustomPrice(event.target.value);
            else setPips(event.target.value);
          }}
        />
      </label>
      <select
        aria-label={`${label} unit`}
        className="field-box rounded-lg px-2 py-2"
        value={unit}
        onChange={(event) => {
          setCustomPrice(undefined);
          setFocusedPrice(undefined);
          onUnitChange(event.target.value === "price" ? "price" : "pips");
        }}
      >
        <option value="pips">Pips</option>
        <option value="price">Price</option>
      </select>
      {isPrice && customPrice !== undefined && (
        <button type="button" className="col-span-2 justify-self-start text-xs underline" onClick={() => setCustomPrice(undefined)}>
          Reset {label.toLowerCase()} to live price
        </button>
      )}
    </div>
  );
}
