import { Check } from "lucide-react";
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
  const longPrice = Math.max(prices.sell.length, prices.buy.length) > 11;
  return (
    <div className="order-quote-block">
      <div className="order-quotes" role="group" aria-label="Order side" data-selected={selectedSide} data-long-price={longPrice}>
        {(["Sell", "Buy"] as const).map((side) => {
          const sell = side === "Sell";
          const price = sell ? prices.sell : prices.buy;
          return (
            <Button key={side} variant="unstyled" {...buttonProps(side)}
              className={sell ? "sell-quote" : "buy-quote"}>
              <span className="quote-side">
                {side}{limit && " Limit"}
                {selectedSide === side && <Check size={14} strokeWidth={2.5} aria-hidden />}
                {!limit && <span className="woxb-metric-label">{sell ? "Bid" : "Ask"}</span>}
              </span>
              <strong className="woxb-metric-value">{price}</strong>
            </Button>
          );
        })}
      </div>
      <div className="order-spread woxb-metric-label" title="Spread">
        <span>Spread</span>
        <span>{prices.spread}{prices.spread !== "—" && currency ? " " + currency : ""}</span>
      </div>
    </div>
  );
}
