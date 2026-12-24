import { ArrowDownRight, ArrowUpRight, Check } from "lucide-react";
import type { ComponentProps } from "react";
import { Button } from "@/src/components/ui/button";
import type { TradeSide } from "@/src/services/api/trade/trade.types";
import type { orderPrices } from "./orderPrices";

type BuySellPanelProps = {
  prices: ReturnType<typeof orderPrices>;
  currency?: string;
  selectedSide?: TradeSide;
  limit?: boolean;
  buttonProps: (side: TradeSide) => ComponentProps<typeof Button>;
};

export default function BuySellPanel({ prices, currency, selectedSide, limit, buttonProps }: BuySellPanelProps) {
  return (
    <div className="order-quote-block">
      <div className="order-quotes" role="group" aria-label="Order side" data-selected={selectedSide}>
        {(["Sell", "Buy"] as const).map((side) => (
          <Button key={side} variant="unstyled" {...buttonProps(side)}
            className={side === "Sell" ? "sell-quote" : "buy-quote"}>
            <span className="quote-side">
              {side === "Sell" ? <ArrowDownRight size={15} /> : <ArrowUpRight size={15} />}
              {side}{limit && " Limit"}
              {selectedSide === side && <Check className="quote-check" size={14} aria-hidden />}
            </span>
            <strong className="woxb-metric-value">
              {side === "Sell" ? prices.sell : prices.buy}
            </strong>
          </Button>
        ))}
      </div>
      <div className="order-spread woxb-metric-label" title="Spread">
        <span>Spread</span>
        <span>{prices.spread}{prices.spread !== "—" && currency ? " " + currency : ""}</span>
      </div>
    </div>
  );
}
