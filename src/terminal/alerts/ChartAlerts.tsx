import { Button } from "@/src/components/ui/button";
import { createContext, useContext, useImperativeHandle, useLayoutEffect, useRef, type Ref, type RefObject } from "react";
import type { IChartApi, ISeriesApi } from "lightweight-charts";
import { GripVertical } from "lucide-react";
import { getQuoteSymbol } from "../market-watch/symbols.data";
import { priceText, priceUnits } from "./priceAlerts";
import type { PriceAlerts } from "./usePriceAlerts";

type ChartAlerts = {
  alerts: PriceAlerts;
  showDraft: boolean;
  createAt: (price: number) => void;
  openPanel: () => void;
};

export const ChartAlertsContext = createContext<ChartAlerts | null>(null);

type Props = {
  ref: Ref<() => void>;
  chart: RefObject<IChartApi | null>;
  series: RefObject<ISeriesApi<"Candlestick"> | null>;
  symbol: string;
  interactive: boolean;
};

export function AlertLines({ ref, chart, series, symbol, interactive }: Props) {
  const context = useContext(ChartAlertsContext);
  const root = useRef<HTMLDivElement>(null);
  const drag = useRef<{ pointer: number; offset: number } | null>(null);
  const draft = context?.showDraft && context.alerts.draft?.symbol === symbol ? context.alerts.draft : null;

  function sync() {
    const container = root.current;
    const pane = chart.current?.paneSize();
    const candles = series.current;
    if (!container || !pane || !candles) return;
    container.style.width = pane.width + "px";
    container.style.height = pane.height + "px";
    for (const line of container.querySelectorAll<HTMLElement>("[data-alert-price]")) {
      const y = candles.priceToCoordinate(Number(line.dataset.alertPrice));
      line.hidden = y === null || y < 0 || y > pane.height;
      if (!line.hidden) line.style.top = y + "px";
    }
  }

  useImperativeHandle(ref, () => sync);
  useLayoutEffect(sync);

  if (!context) return null;
  const { alerts, openPanel } = context;
  const lines = alerts.active.filter(alert => getQuoteSymbol(alert.symbol) === symbol && alert.id !== draft?.id);
  if (!lines.length && !draft) return null;

  return <div className="chart-alerts" ref={root}>
    {lines.map(alert => (
      <div key={alert.id} data-alert-price={alert.target_price}>
        <Button variant="outline" type="button" disabled={!interactive || !!draft || alerts.busy} title="Edit price alert"
          onClick={() => { openPanel(); alerts.edit(alert); }}>
          {alert.price_side === "bid" ? "Bid" : "Ask"} {priceText(symbol, Number(alert.target_price))}
        </Button>
      </div>
    ))}
    {draft && Number(draft.price) > 0 && Number.isFinite(Number(draft.price)) && (
      <div className="chart-alert-draft" data-alert-price={draft.price}>
        <Button variant="outline" type="button" title="Drag to change alert price" disabled={!interactive || alerts.busy}
          onPointerDown={event => {
            const y = series.current?.priceToCoordinate(Number(draft.price));
            if (!event.isPrimary || event.button !== 0 || y == null) return;
            event.currentTarget.setPointerCapture(event.pointerId);
            drag.current = { pointer: event.pointerId, offset: event.clientY - y };
          }}
          onPointerMove={event => {
            if (event.pointerId !== drag.current?.pointer) return;
            const y = event.clientY - drag.current.offset;
            const price = series.current?.coordinateToPrice(Math.max(1, Math.min(y, (root.current?.clientHeight ?? 0) - 1)));
            if (price && price > 0) alerts.setDraft({ ...draft, price: price.toFixed(priceUnits(symbol).precision) });
          }}
          onLostPointerCapture={() => { drag.current = null; }}
          onKeyDown={event => {
            if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
            event.preventDefault();
            const { precision } = priceUnits(symbol);
            const price = Number(draft.price) + (event.key === "ArrowUp" ? 1 : -1) * 10 ** -precision;
            if (price > 0) alerts.setDraft({ ...draft, price: price.toFixed(precision) });
          }}>
          <GripVertical size={12} /> {draft.side === "bid" ? "Bid" : "Ask"} {priceText(symbol, Number(draft.price))}
        </Button>
      </div>
    )}
  </div>;
}
