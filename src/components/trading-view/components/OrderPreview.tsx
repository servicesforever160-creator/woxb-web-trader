import { Button } from "@/src/components/ui/button";
import { useImperativeHandle, useLayoutEffect, useRef, useState, type PointerEvent, type Ref, type RefObject } from "react";
import type { IChartApi, ISeriesApi } from "lightweight-charts";
import type { TradeProtectionLevel } from "@/src/services/api/trade/trade.types";
import { direction, type OrderDraft } from "@/src/terminal/order-panel/useOrderDraft";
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
  y: number;
  frame?: number;
  moved: boolean;
} & ({ level: "entry"; original: string } | { level: TradeProtectionLevel });

function cancelFrame(current: Drag | null) {
  if (current?.frame !== undefined) cancelAnimationFrame(current.frame);
}

// Only edits the draft. Live positions have a separate chart layer.
export default function OrderPreview({ ref, chart, series, order, entry, dragLines }: Props) {
  const root = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const [preview, setPreview] = useState<{ level: TradeProtectionLevel; price: number } | null>(null);
  const { previewSide: side, precision, volume, pipSize } = order;
  const pending = order.orderType === "pending";
  const awaitingSide = pending && !order.oneClick && !order.side;
  const levelsOnly = order.riskMode && !side;
  // The calculator needs its own placement controls even when chart levels are hidden.
  const riskControls = order.riskMode && !!side;
  const wide = levelsOnly || (pending && order.pendingType !== "limit");
  const volumeBadge = <strong>{side === "Buy" ? "+" : side === "Sell" ? "−" : ""}{volume || "—"}</strong>;
  const entryLabel = awaitingSide ? "Pending" : [side, order.pendingLabel].filter(Boolean).join(" ");
  const dismiss = order.oneClick ? () => order.setEntryPrice("") : order.cancel;
  const dismissLabel = order.oneClick ? "Clear limit price" : "Cancel order draft";
  const { prefs } = usePreferences();
  const displayedPrice = (level: TradeProtectionLevel) =>
    preview?.level === level ? preview.price : order.priceAt(level, entry);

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
      const price = displayedPrice(level);
      const y = price === undefined ? null : candles.priceToCoordinate(price);
      const key = names[level];
      const line = container.querySelector<HTMLElement>('[data-level="' + key + '"]');
      if (!line) continue;
      const top = y === null ? origin : clamp(y);
      line.style.top = top + "px";
      if (!levelsOnly && preview?.level === level) {
        line.style.setProperty("--zone-top", Math.min(0, origin - top) + "px");
        line.style.setProperty("--zone-height", Math.abs(origin - top) + "px");
      }
      rows.push({ line, top, active: y !== null });
      line.dataset.edge = y !== null && y < 0 ? "above" : y !== null && y > pane.height ? "below" : "";
    }
    const ends = [origin, ...rows.map(row => row.top)];
    container.style.setProperty("--connector-top", Math.min(...ends) + "px");
    container.style.setProperty("--connector-bottom", Math.max(...ends) + "px");
    const crowded = rows.length === 2 && Math.abs(rows[0].top - rows[1].top) < 26;
    const axis = levelsOnly ? [] : [origin];
    const spacing = wide || preview ? (window.matchMedia("(pointer: coarse)").matches ? 27 : 20) : 19;
    for (const { line, top, active } of rows) {
      // Stack the dragged badge vertically so it doesn't jump sideways near entry.
      const stacked = active && (wide || line.dataset.dragging === "true");
      line.dataset.near = String(!stacked && (crowded || Math.abs(top - origin) < 26));
      if (!active) continue;
      // Keep the axis tags readable even if the order levels nearly coincide.
      const sign = top < origin ? -1 : 1;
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
  useLayoutEffect(() => () => cancelFrame(drag.current), []);

  function setOpenPrice(price: number) {
    const value = price.toFixed(precision);
    if (Number.isFinite(price) && Number(value) > 0) order.setEntryPrice(value);
  }

  function place(level: TradeProtectionLevel, y?: number, previewOnly = false) {
    const candles = series.current;
    const pane = chart.current?.paneSize();
    if (!candles || !pane) return;
    const unit = order[level].unit;
    if (!side && (!levelsOnly || unit !== "price" || y === undefined)) return;
    const sign = side ? direction(side, level) : 0;
    const start = candles.priceToCoordinate(entry);
    if (start === null) return;
    const cursor = y ?? (start - sign * Math.min(60, pane.height * 0.12));
    const raw = candles.coordinateToPrice(Math.max(0, Math.min(pane.height, cursor)));
    if (raw === null) return;
    let target: number = raw;
    if (side) {
      const other = level === "take_profit" ? order.stop_loss : order.take_profit;
      // The first absolute level can define either direction before Buy/Sell is chosen.
      const freeDrag = awaitingSide && unit === "price" && !other.value && y !== undefined;
      const moveSign = freeDrag && raw !== entry ? Math.sign(raw - entry) : sign;
      const distance = Math.max(10 ** -precision, (raw - entry) * moveSign);
      target = entry + moveSign * distance;
    }
    const price = Number(target.toFixed(precision));
    if (!Number.isFinite(price) || price <= 0) return;
    if (previewOnly) {
      setPreview({ level, price });
      return;
    }
    const value = unit === "pips" ? Number((Math.abs(price - entry) / pipSize).toFixed(6)) : price;
    order.setLevel(level, { unit, value: String(value) });
  }

  function updateDrag(current: Drag, previewOnly: boolean) {
    if (current.level === "entry") {
      const pane = chart.current?.paneSize();
      if (!pane) return;
      const price = series.current?.coordinateToPrice(Math.max(0, Math.min(pane.height, current.y)));
      if (price != null) setOpenPrice(price);
    } else place(current.level, current.y, previewOnly);
  }

  function move(event: PointerEvent<HTMLButtonElement>) {
    const current = drag.current;
    if (!current || current.id !== event.pointerId) return;
    current.moved ||= Math.abs(event.clientY - current.start) >= 2;
    current.y = event.clientY - current.offset;
    // Keep TP/SL motion local to the overlay. Only commit the last sample on release.
    if (!current.moved || current.frame !== undefined) return;
    current.frame = requestAnimationFrame(() => {
      current.frame = undefined;
      if (drag.current === current) updateDrag(current, true);
    });
  }

  function abort() {
    const current = drag.current;
    if (!current) return;
    cancelFrame(current);
    drag.current = null;
    setPreview(null);
    if (current.level === "entry") order.setEntryPrice(current.original);
  }

  function startDrag(event: PointerEvent<HTMLButtonElement>, level: TradeProtectionLevel | "entry") {
    if (!event.isPrimary || event.button !== 0 || !root.current || drag.current) return;
    const bounds = event.currentTarget.closest(".preview-level, .preview-entry")?.getBoundingClientRect();
    if (!bounds) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const y = bounds.top - root.current.getBoundingClientRect().top;
    const pointer = { id: event.pointerId, start: event.clientY, y,
      offset: event.clientY - y, moved: false };
    drag.current = level === "entry"
      ? { ...pointer, level, original: order.entryPrice }
      : { ...pointer, level };
  }

  function endDrag(event: PointerEvent<HTMLButtonElement>) {
    const current = drag.current;
    if (!current || event.pointerId !== current.id) return;
    cancelFrame(current);
    drag.current = null;
    setPreview(null);
    if (current.moved || Math.abs(event.clientY - current.start) >= 2) {
      current.y = event.clientY - current.offset;
      updateDrag(current, false);
    } else if (current.level !== "entry" && order.priceAt(current.level, entry) === undefined) {
      place(current.level);
    }
  }

  return (
    <div ref={root} className="order-preview" data-risk-controls={riskControls} data-pending={pending} data-wide={wide} data-side={awaitingSide ? undefined : side} data-align={prefs.alignment} data-drag-lines={dragLines} role="group"
      aria-label={pending ? "Pending order preview" : "Market order preview"}
      onKeyDown={event => {
        if (event.key !== "Escape") return;
        event.stopPropagation();
        if (drag.current) abort();
        else dismiss();
      }}>
      {!levelsOnly && <div className="preview-entry">
        {pending && <span className="preview-axis">{entry.toLocaleString("en-US", {
          minimumFractionDigits: precision, maximumFractionDigits: 8,
        })}</span>}
        <div className="preview-volume" title={entryLabel + " " + volume + " lots · " + entry.toFixed(precision)}>
          {order.entry === undefined && <span title="Indicative chart price">≈</span>}
          {pending ? (
            <Button variant="unstyled" type="button" className="preview-handle" aria-label="Move open price"
              aria-description={entryLabel + " " + volume + " lots"}
              title={`${entryLabel} · ${entry} · Drag to change open price`}
              onPointerDown={event => startDrag(event, "entry")} onPointerMove={move}
              onPointerUp={endDrag} onPointerCancel={abort} onLostPointerCapture={abort}
              onKeyDown={event => {
                if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
                event.preventDefault();
                event.stopPropagation();
                setOpenPrice(entry + (event.key === "ArrowUp" ? pipSize : -pipSize));
              }}>
              {wide ? <>
                <span className="preview-lots">{volume || "—"}</span>
                <span className="preview-amount">{entryLabel}</span>
              </> : volumeBadge}
            </Button>
          ) : volumeBadge}
          <Button variant="unstyled" type="button" aria-label={dismissLabel} title={dismissLabel} onClick={dismiss}>×</Button>
        </div>
      </div>}
      {(side || levelsOnly) && levels.map(level => {
        const name = names[level];
        const dragging = preview?.level === level;
        const price = displayedPrice(level);
        const active = price !== undefined;
        if (!riskControls && (!prefs.levels || (!active && (levelsOnly || !prefs.autoLevels)))) return null;
        const estimate = order.estimate(level, dragging ? price : undefined);
        const priceText = price?.toLocaleString("en-US", { minimumFractionDigits: precision, maximumFractionDigits: precision });
        const label = levelsOnly ? priceText : estimate?.amount ?? estimate?.pips ?? (dragging ? "—" : name);
        return (
          <div className="preview-level" key={level} data-level={name} data-set={active} data-dragging={dragging}>
            {dragging && !levelsOnly && <span className="preview-zone" aria-hidden="true" />}
            {active && <span className="preview-axis">{priceText}</span>}
            <div className="preview-control">
              <Button variant="unstyled" type="button" className="preview-handle" aria-label={active ? "Move " + name : "Set " + name}
                title={levelsOnly ? `${name} · ${priceText} · Drag to move`
                  : active ? `${name} · ${priceText} · ${volume} lots · ${label} ${estimate?.hint ?? ""} Drag to move.` : "Click or drag to set " + name}
                onPointerDown={event => startDrag(event, level)}
                onPointerMove={move}
                onPointerUp={endDrag}
                onPointerCancel={abort}
                onLostPointerCapture={abort}
                onClick={event => { if (event.detail === 0 && !active) place(level); }}
                onKeyDown={event => {
                  if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
                  event.preventDefault();
                  const next = (price ?? entry) + (event.key === "ArrowUp" ? 1 : -1) * pipSize;
                  const y = series.current?.priceToCoordinate(next);
                  if (y != null) place(level, y);
                }}>
                {active ? <>
                  <span className="preview-lots">{order.riskMode || dragging ? name : volume || "—"}</span>
                  <span className="preview-amount">{label}</span>
                  <span className="preview-short-label">{name}</span>
                </> : name}
              </Button>
              {active && !dragging && <Button variant="unstyled" type="button" title={"Remove " + name} aria-label={"Remove draft " + name}
                onClick={() => order.setLevel(level, { ...order[level], value: "" })}>×</Button>}
            </div>
          </div>
        );
      })}
    </div>
  );
}
