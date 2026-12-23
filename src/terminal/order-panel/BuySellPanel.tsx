import { ArrowDownRight, ArrowUpRight, Check } from "lucide-react";
import type { ComponentProps } from "react";
import { Button } from "@/src/components/ui/button";
import type { TradeSide } from "@/src/services/api/trade/trade.types";
import type { orderPrices } from "./orderPrices";

type BuySellPanelProps = {
  prices: ReturnType<typeof orderPrices>;
  currency?: string;
  selectedSide?: TradeSide;
  compact?: boolean;
  limit?: boolean;
  buttonProps: (side: TradeSide) => ComponentProps<typeof Button>;
};

function QuotePrice({ price }: { price: string }) {
  const [whole, decimals] = price.split(".");
  if (!decimals || decimals.length > 5) return price;
  const fraction = decimals.length === 3 || decimals.length === 5;
  const digits = fraction ? decimals.slice(0, -1) : decimals;
  return <>{whole}.{digits.slice(0, -2)}<b>{digits.slice(-2)}</b>{fraction && <sup>{decimals.at(-1)}</sup>}</>;
}

export default function BuySellPanel({ prices, currency, selectedSide, compact, limit, buttonProps }: BuySellPanelProps) {
  return (
    <div className="order-quote-block">
      <div className="order-quotes" role="group" aria-label="Order side" data-selected={selectedSide}>
        {(["Sell", "Buy"] as const).map((side) => (
          <Button key={side} variant="unstyled" {...buttonProps(side)}
            className={side === "Sell" ? "sell-quote" : "buy-quote"}>
            <span className="quote-side">
              {!compact && (side === "Sell" ? <ArrowDownRight size={15} /> : <ArrowUpRight size={15} />)}
              {side}{limit && " Limit"}
              {selectedSide === side && <Check className="quote-check" size={14} aria-hidden />}
            </span>
            <strong className="woxb-metric-value">
              {compact ? <QuotePrice price={side === "Sell" ? prices.sell : prices.buy} />
                : side === "Sell" ? prices.sell : prices.buy}
            </strong>
          </Button>
        ))}
      </div>
      <div className="order-spread woxb-metric-label" title="Spread">
        <span className={compact ? "sr-only" : undefined}>Spread</span>
        <span>{prices.spread}{prices.spread !== "—" && currency ? " " + currency : ""}</span>
      </div>
    </div>
  );
}
