import { Button } from "@/src/components/ui/button";
import { useImperativeHandle, useLayoutEffect, useRef, type PointerEvent, type Ref, type RefObject } from "react";
import type { IChartApi, ISeriesApi } from "lightweight-charts";
import type { TradeProtectionLevel } from "@/src/services/api/trade/trade.types";
import { direction, type OrderDraft, type ProtectionField } from "@/src/terminal/order-panel/useOrderDraft";
import "./OrderPreview.css";
import { usePreferences } from "@/src/terminal/settings/useTerminalSettings";

type Props = {
  ref: Ref<() => void>;
  chart: RefObject<IChartApi | null>;
  series: RefObject<ISeriesApi<"Candlestick"> | null>;
  order: OrderDraft;
  entry: number;
  dragLines: boolean;
};

const levels = ["take_profit", "stop_loss"] as const;
const names = { take_profit: "TP", stop_loss: "SL" };

type Drag = {
  id: number;
  start: number;
  offset: number;
  moved: boolean;
} & ({ level: "entry"; original: string } | { level: TradeProtectionLevel; original: ProtectionField });

// Only edits the draft. Live positions have a separate chart layer.
export default function OrderPreview({ ref, chart, series, order, entry, dragLines }: Props) {
  const root = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const { side, precision, volume, pipSize } = order;
  const pending = order.orderType === "pending";
  const entryLabel = [side, order.pendingLabel].filter(Boolean).join(" ");
  const { prefs } = usePreferences();

  function sync() {
    const container = root.current;
    const pane = chart.current?.paneSize();
    const candles = series.current;
    if (!container || !pane || !candles) return;
    const entryY = candles.priceToCoordinate(entry);
    container.hidden = entryY === null || !pane.height;
    if (entryY === null) return;
    const clamp = (value: number) => Math.max(12, Math.min(pane.height - 12, value));
    const origin = clamp(entryY);
    container.style.setProperty("--pane", pane.width + "px");
    container.style.height = pane.height + "px";
    container.style.setProperty("--entry", origin + "px");
    const rows: { line: HTMLElement; top: number; active: boolean }[] = [];
    for (const level of levels) {
      const price = order.priceAt(level, entry);
      const y = price === undefined ? null : candles.priceToCoordinate(price);
      const key = names[level];
      const line = container.querySelector<HTMLElement>('[data-level="' + key + '"]');
      if (!line) continue;
      const top = y === null ? origin : clamp(y);
      line.style.top = top + "px";
      rows.push({ line, top, active: y !== null });
      line.dataset.edge = y !== null && y < 0 ? "above" : y !== null && y > pane.height ? "below" : "";
    }
    const ends = [origin, ...rows.map(row => row.top)];
    container.style.setProperty("--connector-top", Math.min(...ends) + "px");
    container.style.setProperty("--connector-bottom", Math.max(...ends) + "px");
    const crowded = rows.length === 2 && Math.abs(rows[0].top - rows[1].top) < 26;
    const axis = [origin];
    for (const { line, top, active } of rows) {
      line.dataset.near = String(!(pending && active) && (crowded || Math.abs(top - origin) < 26));
      if (!active) continue;
      // Keep the axis tags readable even if the order levels nearly coincide.
      const sign = top < origin ? -1 : 1;
      const spacing = pending ? (window.matchMedia("(pointer: coarse)").matches ? 27 : 20) : 19;
      const candidates = axis.flatMap(y => [clamp(y + sign * spacing), clamp(y - sign * spacing)]);
      const label = [top, ...candidates.sort((a, b) => Math.abs(a - top) - Math.abs(b - top))]
        .find(y => axis.every(other => Math.abs(other - y) >= spacing - 0.01)) ?? top;
      axis.push(label);
      line.style.setProperty("--label-offset", label - top + "px");
    }
  }

  // The chart also calls this after rescaling, panning or resizing without a React render.
  useImperativeHandle(ref, () => sync);
  useLayoutEffect(sync);

  function setOpenPrice(price: number) {
    const value = price.toFixed(precision);
    if (Number.isFinite(price) && Number(value) > 0) order.setEntryPrice(value);
  }

  function place(level: TradeProtectionLevel, y?: number) {
    const candles = series.current;
    const pane = chart.current?.paneSize();
    if (!side || !candles || !pane) return;
    const sign = direction(side, level);
    const start = candles.priceToCoordinate(entry);
    if (start === null) return;
    const cursor = y ?? (start - sign * Math.min(60, pane.height * 0.12));
    const raw = candles.coordinateToPrice(Math.max(0, Math.min(pane.height, cursor)));
    if (raw === null) return;
    const tick = 10 ** -precision;
    const distance = Math.max(tick, (raw - entry) * sign);
    const price = Number((entry + sign * distance).toFixed(precision));
    if (price <= 0) return;
    const unit = order[level].unit;
    const value = unit === "pips" ? Number((Math.abs(price - entry) / pipSize).toFixed(6)) : price;
    order.setLevel(level, { unit, value: String(value) });
  }

  function move(event: PointerEvent<HTMLButtonElement>) {
    const current = drag.current;
    if (!current || current.id !== event.pointerId || !root.current) return;
    current.moved ||= Math.abs(event.clientY - current.start) >= 2;
    if (current.moved) {
      const y = event.clientY - root.current.getBoundingClientRect().top - current.offset;
      if (current.level === "entry") {
        const price = series.current?.coordinateToPrice(Math.max(0, Math.min(root.current.clientHeight, y)));
        if (price != null) setOpenPrice(price);
      } else place(current.level, y);
    }
  }

  function abort() {
    const current = drag.current;
    drag.current = null;
    if (current?.level === "entry") order.setEntryPrice(current.original);
    else if (current) order.setLevel(current.level, current.original);
  }

  function startDrag(event: PointerEvent<HTMLButtonElement>, level: TradeProtectionLevel | "entry") {
    if (!event.isPrimary || event.button !== 0 || !root.current || drag.current) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const bounds = event.currentTarget.closest(".preview-level, .preview-entry")?.getBoundingClientRect();
    if (!bounds) return;
    const pointer = { id: event.pointerId, start: event.clientY,
      offset: event.clientY - bounds.top, moved: false };
    drag.current = level === "entry"
      ? { ...pointer, level, original: order.entryPrice }
      : { ...pointer, level, original: order[level] };
  }

  function endDrag(event: PointerEvent<HTMLButtonElement>) {
    const current = drag.current;
    if (!current || event.pointerId !== current.id) return;
    move(event);
    if (!current.moved && current.level !== "entry" && order.priceAt(current.level, entry) === undefined) {
      place(current.level);
    }
    drag.current = null;
  }

  return (
    <div ref={root} className="order-preview" data-pending={pending} data-side={side} data-align={prefs.alignment} data-drag-lines={dragLines} role="group"
      aria-label={order.orderType === "pending" ? "Pending order preview" : "Market order preview"}
      onKeyDown={event => {
        if (event.key !== "Escape") return;
        event.stopPropagation();
        if (drag.current) abort();
        else order.cancel();
      }}>
      <div className="preview-entry">
        {pending && <span className="preview-axis">{entry.toLocaleString("en-US", {
          minimumFractionDigits: precision, maximumFractionDigits: 8,
        })}</span>}
        <div className="preview-volume" title={side + " " + volume + " lots · " + entry.toFixed(precision)}>
          {order.entry === undefined && <span title="Indicative chart price">≈</span>}
          {pending ? (
            <Button variant="unstyled" type="button" className="preview-handle" aria-label="Move open price"
              title={`${entryLabel} · ${entry} · Drag to change open price`}
              onPointerDown={event => startDrag(event, "entry")} onPointerMove={move}
              onPointerUp={endDrag} onPointerCancel={abort} onLostPointerCapture={abort}
              onKeyDown={event => {
                if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
                event.preventDefault();
                event.stopPropagation();
                setOpenPrice(entry + (event.key === "ArrowUp" ? pipSize : -pipSize));
              }}>
              <span className="preview-lots">{volume || "—"}</span>
              <span className="preview-amount">{entryLabel}</span>
            </Button>
          ) : <strong>{side === "Buy" ? "+" : "−"}{volume || "—"}</strong>}
          <Button variant="unstyled" type="button" aria-label="Cancel order draft" title="Cancel order draft" onClick={order.cancel}>×</Button>
        </div>
      </div>
      {levels.map(level => {
        const name = names[level];
        const price = order.priceAt(level, entry);
        const active = price !== undefined;
        if (!prefs.levels || (!active && !prefs.autoLevels)) return null;
        const estimate = order.estimate(level);
        const priceText = price?.toLocaleString("en-US", { minimumFractionDigits: precision, maximumFractionDigits: precision });
        const label = estimate?.amount ?? name;
        return (
          <div className="preview-level" key={level} data-level={name} data-set={active}>
            {active && <span className="preview-axis">{priceText}</span>}
            <div className="preview-control">
              <Button variant="unstyled" type="button" className="preview-handle" aria-label={active ? "Move " + name : "Set " + name}
                title={active ? `${name} · ${priceText} · ${volume} lots · ${label} ${estimate?.hint ?? ""} Drag to move.` : "Click or drag to set " + name}
                onPointerDown={event => startDrag(event, level)}
                onPointerMove={move}
                onPointerUp={endDrag}
                onPointerCancel={abort}
                onLostPointerCapture={abort}
                onClick={event => { if (event.detail === 0 && !active) place(level); }}
                onKeyDown={event => {
                  if (!side || (event.key !== "ArrowUp" && event.key !== "ArrowDown")) return;
                  event.preventDefault();
                  const next = (price ?? entry) + (event.key === "ArrowUp" ? 1 : -1) * pipSize;
                  const y = series.current?.priceToCoordinate(next);
                  if (y != null) place(level, y);
                }}>
                {active ? <>
                  <span className="preview-lots">{volume || "—"}</span>
                  <span className="preview-amount">{label}</span>
                  <span className="preview-short-label">{name}</span>
                </> : name}
              </Button>
              {active && <Button variant="unstyled" type="button" title={"Remove " + name} aria-label={"Remove draft " + name}
                onClick={() => order.setLevel(level, { ...order[level], value: "" })}>×</Button>}
            </div>
          </div>
        );
      })}
    </div>
  );
}
