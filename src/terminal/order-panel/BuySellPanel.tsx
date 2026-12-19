import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { Button } from "@/src/components/ui/button";
import type { TradeSide } from "@/src/services/api/trade/trade.types";
import type { orderPrices } from "./orderPrices";

type BuySellPanelProps = {
  prices: ReturnType<typeof orderPrices>;
  currency?: string;
  selectedSide?: TradeSide;
  onSelect: (side: TradeSide) => void;
};

function QuotePrice({ value }: { value: string }) {
  const [whole, fraction] = value.split(".");
  if (!fraction || value.length > 10) return <strong>{value}</strong>;
  const trailingDigit = fraction.length === 3 || fraction.length === 5;
  const digits = trailingDigit ? fraction.slice(0, -1) : fraction;
  return (
    <strong>
      {whole}.{digits.slice(0, -2)}<b>{digits.slice(-2)}</b>
      {trailingDigit && <sup>{fraction.at(-1)}</sup>}
    </strong>
  );
}

export default function BuySellPanel({ prices, currency, selectedSide, onSelect }: BuySellPanelProps) {
  return (
    <div>
      <div className="order-quotes" role="group" aria-label="Order side" data-selected={selectedSide}>
        {(["Sell", "Buy"] as const).map((side) => (
          <Button key={side} variant="unstyled" type="button"
            className={side === "Sell" ? "sell-quote" : "buy-quote"}
            aria-pressed={selectedSide === side} onClick={() => onSelect(side)}>
            <span className="quote-side">{side === "Sell" ? <ArrowDownRight size={15} /> : <ArrowUpRight size={15} />}{side}</span>
            <QuotePrice value={side === "Sell" ? prices.sell : prices.buy} />
          </Button>
        ))}
        <span className="order-spread" title="Spread">
          {prices.spread}{prices.spread !== "—" && currency ? " " + currency : ""}
        </span>
      </div>
    </div>
  );
}
