import { useEffect, useRef, useState, type PointerEvent } from "react";
import type { IChartApi } from "lightweight-charts";
import type { ChartCandle } from "../types/chart";
import type { CursorMode } from "./CursorMenu";
import { usePreferences } from "@/src/terminal/settings/useTerminalSettings";
import { chartDate, zoneLabel } from "@/src/terminal/settings/preferences";

type Hold = { x: number; y: number; pointerId: number; timer: number };
type Values = { left: number; top: number; index: number };

export function useCursorGestures(mode: CursorMode, showValues: boolean, candles: ChartCandle[],
  symbol: string, formatPrice: (value: number) => string) {
  const hold = useRef<Hold | null>(null);
  const { prefs: { offset } } = usePreferences();
  const [values, setValues] = useState<Values | null>(null);
  const highlights = useRef<SVGSVGElement>(null);
  const stroke = useRef<{ line: SVGPolylineElement; pointerId: number } | null>(null);

  function cancelHold() {
    if (!hold.current) return;
    window.clearTimeout(hold.current.timer);
    hold.current = null;
    setValues(null);
  }

  useEffect(() => {
    function clear() {
      cancelHold();
      stroke.current?.line.remove();
      stroke.current = null;
    }
    window.addEventListener("blur", clear);
    return () => {
      window.removeEventListener("blur", clear);
      clear();
    };
  }, [mode, showValues, symbol]);

  function handlePointer(event: PointerEvent<HTMLDivElement>, chart: IChartApi, x: number, y: number) {
    const { type, pointerId } = event;
    const down = type === "pointerdown" && event.button === 0;
    const svg = highlights.current;
    if (down) cancelHold();
    if (!event.isPrimary) return false;

    if (mode === "Demonstration" && svg && down && (event.altKey || event.pointerType === "touch")) {
      const { width, height } = chart.paneSize();
      if (x < 0 || y < 0 || x >= width || y >= height) return false;
      event.currentTarget.setPointerCapture(pointerId);
      const line = document.createElementNS("http://www.w3.org/2000/svg", "polyline");
      svg.append(line);
      stroke.current = { line, pointerId };
    }
    if (stroke.current?.pointerId === pointerId) {
      event.stopPropagation();
      event.preventDefault();
      const { line } = stroke.current;
      if (svg && (down || type === "pointermove")) {
        const point = svg.createSVGPoint();
        point.x = x;
        point.y = y;
        line.points.appendItem(point);
      } else {
        stroke.current = null;
        const fade = line.animate([{ opacity: 1 }, { opacity: 0 }], { delay: 1400, duration: 900, fill: "forwards" });
        fade.onfinish = () => line.remove();
      }
      return true;
    }

    if (hold.current?.pointerId === pointerId &&
      (type !== "pointermove" || Math.hypot(x - hold.current.x, y - hold.current.y) > 6)) cancelHold();

    if (showValues && down && mode !== "Eraser") {
      const { width, height } = chart.paneSize();
      const index = chart.timeScale().coordinateToLogical(x);
      if (index !== null && x >= 0 && y >= 0 && x < width && y < height && candles[Math.round(index)]) {
        const left = Math.max(0, x + 190 <= width ? x + 16 : x - 190);
        const top = Math.max(0, Math.min(y - 70, height - 164));
        const timer = window.setTimeout(() => setValues({ left, top, index: Math.round(index) }), 500);
        hold.current = { x, y, timer, pointerId };
      }
    }
    return false;
  }

  const bar = values && candles[values.index];
  const overlay = <>
    {mode === "Demonstration" && <svg className="cursor-highlights" aria-hidden ref={highlights} />}
    {showValues && values && bar && (
      <div role="tooltip" className="cursor-values" style={{ left: values.left, top: values.top }}>
        <strong>{symbol}</strong>
        <time>{chartDate(bar.time * 1000, offset).slice(0, 16).replace("T", " ")} {zoneLabel(offset)}</time>
        <dl>
          {(["open", "high", "low", "close"] as const).map(field => (
            <div key={field}><dt className="capitalize">{field}</dt><dd>{formatPrice(bar[field])}</dd></div>
          ))}
          {Number.isFinite(bar.volume) && <div><dt>Volume</dt><dd>{bar.volume.toLocaleString("en-US")}</dd></div>}
        </dl>
      </div>
    )}
  </>;
  return { handlePointer, cancelHold, overlay };
}
