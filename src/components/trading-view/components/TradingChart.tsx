import { Button } from "@/src/components/ui/button";
import { useImperativeHandle, useEffect, useEffectEvent, useRef, useState } from "react";
import type { PointerEvent, ReactNode, Ref } from "react";
import { CandlestickSeries, createChart, CrosshairMode, MismatchDirection } from "lightweight-charts";
import type { CandlestickData, IChartApi, ISeriesApi, LogicalRange, Time, UTCTimestamp } from "lightweight-charts";
import type { Trade, TradeProtectionLevel } from "@/src/services/api/trade/trade.types";
import type { Candle } from "@/src/types/market";
import type { Theme } from "@/src/terminal/hooks/useTheme";
import IndicatorLegend from "./IndicatorLegend";
import ChartToolbar from "./ChartToolbar";
import LineToolEditor from "./LineToolEditor";
import { CANDLE_COLORS } from "../constants/chart";
import { DRAWING_POINTS, isEditorTool, isPositionTool, isProjectionTool } from "../constants/chartDrawings";
import type { ChartCandle, ChartSettings } from "../types/chart";
import type { ChartDrawing, DrawingPoint, DrawingTool, ToolbarAction } from "../types/chartDrawings";
import type { ChartNavigation } from "../utils/chartNavigation";
import { createDrawingLayer, moveDrawingAnchor, projectDrawingPoint } from "../utils/chartDrawings";
import { createChartSeries } from "../utils/chartSeries";
import { ghostInputs } from "../utils/ghostFeed";
import { DEFAULT_POSITION } from "../utils/positionDrawing";
import { createTradeLineLayer } from "../utils/tradeLines";
import type { TradeLineDrag } from "../utils/tradeLines";

function isCandlestick(bar: { time: Time }): bar is CandlestickData {
  return "open" in bar;
}

export type ChartHandle = { download: () => void };

type TradingChartProps = {
  ref: Ref<ChartHandle>;
  intervalSeconds: number;
  symbol: string;
  theme: Theme;
  candles: Candle[];
  settings: ChartSettings;
  onSettingsChange: (settings: ChartSettings) => void;
  navigation?: ChartNavigation;
  positions: ReadonlyMap<string, Trade>;
  onChangeProtection: (id: string, level: TradeProtectionLevel, price: number) => Promise<void>;
  onLoadOlder: () => void;
  children: ReactNode;
};

export default function TradingChart({
  ref,
  intervalSeconds,
  symbol,
  theme,
  candles,
  settings,
  onSettingsChange,
  navigation,
  positions,
  onChangeProtection,
  onLoadOlder,
  children,
}: TradingChartProps) {
  const chartContainerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  useImperativeHandle(ref, () => ({
    download() {
      const canvas = chartRef.current?.takeScreenshot();
      if (!canvas) return;
      const link = document.createElement("a");
      link.download = symbol.replace("/", "-") + ".png";
      link.href = canvas.toDataURL();
      link.click();
    },
  }), [symbol]);
  const seriesRef = useRef<ISeriesApi<"Candlestick"> | null>(null);
  const updateChartSeries = useRef<ReturnType<typeof createChartSeries> | null>(null);
  const firstTimeRef = useRef<UTCTimestamp | undefined>(undefined);
  const updatingDataRef = useRef(false);
  const renderDrawingsRef = useRef<ReturnType<typeof createDrawingLayer> | null>(null);
  const tradeLinesRef = useRef<ReturnType<typeof createTradeLineLayer> | null>(null);
  const tradeDragRef = useRef<TradeLineDrag | null>(null);
  const savingProtection = useRef(false);
  const nextDrawingId = useRef(0);
  const brushRef = useRef<DrawingPoint[]>([]);
  const lineStart = useRef<{ x: number; y: number; point: DrawingPoint } | null>(null);
  const [tool, setTool] = useState<DrawingTool | "Cross">("Cross");
  const [drawings, setDrawings] = useState<ChartDrawing[]>([]);
  const [draft, setDraft] = useState<DrawingPoint[]>([]);
  const [ghost, setGhost] = useState<ChartDrawing["ghost"]>();
  const [previewPoint, setPreviewPoint] = useState<DrawingPoint | null>(null);
  const [measurement, setMeasurement] = useState<ChartDrawing | null>(null);
  const [activeAnchor, setActiveAnchor] = useState<{ id: number; index: number } | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const anchorDragRef = useRef<{
    index: number; original: ChartDrawing; x: number; y: number; pointerId: number;
  } | null>(null);
  const [magnet, setMagnet] = useState(false);
  const [keepDrawing, setKeepDrawing] = useState(false);
  const [locked, setLocked] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [showObjects, setShowObjects] = useState(false);
  const [projectionOpen, setProjectionOpen] = useState(false);
  const [projectionStyle, setProjectionStyle] = useState<ChartDrawing["style"]>();

  const checkHistory = useEffectEvent((range: LogicalRange | null) => {
    if (!range || updatingDataRef.current) return;

    const bars = seriesRef.current?.barsInLogicalRange(range);
    if (bars && bars.barsBefore < 25) onLoadOlder();
  });

  const addDrawing = (drawingTool: DrawingTool, points: DrawingPoint[], text?: string) => {
    const id = nextDrawingId.current++;
    const source = renderDrawingsRef.current?.candles;
    const pattern = drawingTool === "Bars Pattern" ? source?.range(points[0], points[1]) : undefined;
    if (drawingTool === "Bars Pattern" && pattern?.length) {
      const [start, end] = points;
      points = [
        { ...start, price: pattern[0].open, barOffset: 0 },
        { ...end, price: pattern[pattern.length - 1].close, barOffset: 0 },
      ];
    }
    const style = isProjectionTool(drawingTool) ? projectionStyle : undefined;
    const drawing: ChartDrawing = { id, tool: drawingTool, points, text, pattern, style };
    if (drawingTool === "Ghost Feed") drawing.ghost = ghost;
    if (isPositionTool(drawingTool)) {
      const format = seriesRef.current?.options().priceFormat;
      const precision = symbol.startsWith("XAU/") ? 3 : format?.type === "price" ? format.precision : 5;
      drawing.position = { ...DEFAULT_POSITION, precision };
      drawing.points = points.map(p => ({ ...p, price: Number(p.price.toFixed(precision)) }));
    }
    if (drawingTool === "Measure") {
      setMeasurement(drawing);
    } else {
      setDrawings((current) => [...current, drawing]);
      if (isEditorTool(drawingTool) && !keepDrawing) setSelectedId(id);
    }
    setDraft([]);
    setPreviewPoint(null);
    if (!keepDrawing) setTool("Cross");
  };

  const undoGhostPoint = () => {
    setDraft(current => current.slice(0, -1));
    setPreviewPoint(null);
    chartContainerRef.current?.focus({ preventScroll: true });
  };

  const selectTool = (action: ToolbarAction) => {
    if (tradeDragRef.current || anchorDragRef.current || brushRef.current.length || lineStart.current) return;
    setSelectedId(null);
    switch (action) {
      case "Zoom In": {
        const scale = chartRef.current?.timeScale();
        const range = scale?.getVisibleLogicalRange();
        if (!scale || !range) return;

        const inset = (range.to - range.from) * 0.15;
        if (range.to - range.from > 5) {
          scale.setVisibleLogicalRange({ from: range.from + inset, to: range.to - inset });
        }
        return;
      }
      case "Magnet Mode":
        setMagnet((current) => !current);
        return;
      case "Keep drawing":
        setKeepDrawing((current) => !current);
        return;
      case "Lock all drawings":
        setLocked((current) => !current);
        return;
      case "Hide all drawings":
        setHidden((current) => !current);
        return;
      case "Remove drawings":
        if (!locked) {
          setDrawings(current => current.filter(d => d.locked));
          setDraft([]);
          setPreviewPoint(null);
        }
        return;
      case "Show Object Tree":
        setShowObjects((current) => !current);
        return;
      default:
        setDraft([]);
        setPreviewPoint(null);
        setMeasurement(null);
        setActiveAnchor(null);
        setTool(action);
        chartContainerRef.current?.focus({ preventScroll: true });
    }
  };

  const getPoint = (x: number, y: number, snap: boolean) => {
    const chart = chartRef.current;
    const series = seriesRef.current;
    if (!chart || !series) return null;

    const scale = chart.timeScale();
    const logical = scale.coordinateToLogical(x);
    if (logical === null) return null;

    const index = Math.round(logical);
    const bar = series.dataByIndex(index, MismatchDirection.NearestLeft)
      ?? series.dataByIndex(index, MismatchDirection.NearestRight);
    if (!bar) return null;

    const { time } = bar;
    const anchor = scale.timeToCoordinate(time);
    const price = series.coordinateToPrice(y);
    if (anchor === null || price === null) return null;

    const barSpacing = scale.options().barSpacing;
    if (snap && Math.abs(x - anchor) <= barSpacing / 2 && isCandlestick(bar)) {
      const prices = [bar.open, bar.high, bar.low, bar.close];
      const nearest = prices.reduce((best, value) =>
        Math.abs(value - price) < Math.abs(best - price) ? value : best,
      );
      const snappedY = series.priceToCoordinate(nearest);
      if (snappedY !== null && Math.abs(snappedY - y) <= 12) {
        return { time, price: nearest, barOffset: 0 };
      }
    }

    return { time, price, barOffset: (x - anchor) / barSpacing };
  };

  const handleChartClick = useEffectEvent((x: number, y: number) => {
    if (tool === "Cross" || tool === "Brush" || tool === "Measure" || isEditorTool(tool)) return;

    const point = getPoint(x, y, magnet);
    if (!point) return;

    if (tool === "Text" || tool === "Icon") {
      const text = window.prompt(
        tool === "Text" ? "Chart annotation" : "Choose an icon or emoji",
        tool === "Icon" ? "★" : "",
      );
      if (text?.trim()) addDrawing(tool, [point], text.trim());
      return;
    }

    const points = [...draft, point];
    if (points.length === DRAWING_POINTS[tool]) {
      addDrawing(tool, points);
    } else {
      setDraft(points);
    }
  });

  const updatePreview = useEffectEvent((point?: { x: number; y: number }) => {
    if (tool !== "Cross" && tool !== "Brush" && tool !== "Measure" && !isEditorTool(tool) && draft.length) {
      setPreviewPoint(point ? getPoint(point.x, point.y, magnet) : null);
    }
  });

  function handleTradeLinePointer(event: PointerEvent<HTMLDivElement>, x: number, y: number) {
    const chart = chartRef.current;
    const series = seriesRef.current;
    const layer = tradeLinesRef.current;
    if (!chart || !series || !layer) return false;

    const element = event.currentTarget;
    const drag = tradeDragRef.current;
    const { width, height } = chart.paneSize();

    if (!drag) {
      const inPane = x >= 0 && x < width && y >= 0 && y < height;
      const line = inPane && !savingProtection.current ? layer.findProtection(x, y) : null;
      if (event.type === "pointermove") {
        element.style.cursor = line ? "ns-resize" : "";
        return false;
      }
      if (event.type !== "pointerdown" || event.button !== 0 || !line || !positions.has(line.tradeId)) return false;

      const lineY = series.priceToCoordinate(line.price);
      if (lineY === null) return false;

      event.preventDefault();
      event.stopPropagation();
      element.setPointerCapture(event.pointerId);
      element.style.cursor = "ns-resize";
      chart.applyOptions({ handleScroll: { pressedMouseMove: false, horzTouchDrag: false, vertTouchDrag: false } });
      tradeDragRef.current = {
        line,
        pointerId: event.pointerId,
        startY: y,
        offsetY: y - lineY,
        moved: false,
      };
      return true;
    }

    if (drag.pointerId !== event.pointerId) return true;

    event.preventDefault();
    event.stopPropagation();
    drag.moved ||= Math.abs(y - drag.startY) >= 2;

    const coordinate = Math.max(0, Math.min(height - 1, y - drag.offsetY));
    const rawPrice = series.coordinateToPrice(coordinate);
    const format = series.options().priceFormat;
    const precision = format.type === "price" ? format.precision : 8;
    const price = rawPrice === null ? NaN : Number(rawPrice.toFixed(precision));
    const valid = Number.isFinite(price) && price > 0 && positions.has(drag.line.tradeId);

    if (event.type === "pointermove") {
      if (drag.moved && valid) layer.setPreview({ ...drag.line, price });
      return true;
    }

    tradeDragRef.current = null;
    element.style.cursor = "";
    if (element.hasPointerCapture(event.pointerId)) element.releasePointerCapture(event.pointerId);
    chart.applyOptions({ handleScroll: { pressedMouseMove: true, horzTouchDrag: true, vertTouchDrag: true } });

    if (event.type === "pointerup" && drag.moved && valid && price !== drag.line.price) {
      layer.setPreview({ ...drag.line, price });
      savingProtection.current = true;
      void onChangeProtection(drag.line.tradeId, drag.line.level, price).finally(() => {
        savingProtection.current = false;
        layer.setPreview(null);
      });
    } else {
      layer.setPreview(null);
    }
    return true;
  }

  const handleAnchorPointer = (event: PointerEvent<HTMLDivElement>) => {
    const chart = chartRef.current;
    const series = seriesRef.current;
    if (!chart || !series || (tool !== "Cross" && !tradeDragRef.current)) return;
    if (event.type === "pointerdown" && measurement) setMeasurement(null);

    const element = event.currentTarget;
    const bounds = element.getBoundingClientRect();
    const x = event.clientX - bounds.left;
    const y = event.clientY - bounds.top;
    const drag = anchorDragRef.current;
    if (!drag && handleTradeLinePointer(event, x, y)) return;

    if (drag) {
      if (event.pointerId !== drag.pointerId) return;
      const { original, index } = drag;
      const dx = x - drag.x;
      const dy = y - drag.y;
      let next = original;
      if (event.type !== "pointercancel" && Math.hypot(dx, dy) > 2) {
        if (index < 0) {
          const points = original.points.map(point => {
            const anchor = projectDrawingPoint(chart, series, point);
            return anchor && getPoint(anchor.x + dx, anchor.y + dy, false);
          });
          if (points.every(p => p !== null)) next = { ...original, points };
        } else {
          let point = getPoint(x, y, magnet);
          if (original.position && (index === 0 || index === 3)) {
            const fixed = projectDrawingPoint(chart, series, original.points[index === 0 ? 1 : 0]);
            if (fixed) point = getPoint(index === 0 ? Math.min(x, fixed.x - 24) : Math.max(x, fixed.x + 24), y, false);
          }
          if (point) next = moveDrawingAnchor(original, index, point);
        }
      }
      if (original.tool !== "Regression Trend" || next.points[0].time !== next.points[1].time) {
        setDrawings(current => current.map(d => d.id === original.id ? next : d));
      }

      if (event.type !== "pointermove") {
        anchorDragRef.current = null;
        element.releasePointerCapture(event.pointerId);
      }
      return;
    }

    if (locked || hidden) return;
    const { width, height } = chart.paneSize();
    if (x < 0 || x >= width || y < 0 || y >= height) {
      if (activeAnchor) setActiveAnchor(null);
      return;
    }

    for (let drawingIndex = drawings.length - 1; drawingIndex >= 0; drawingIndex--) {
      const drawing = drawings[drawingIndex];
      if (drawing.tool === "Brush") continue;

      const editable = isEditorTool(drawing.tool);
      const index = editable
        ? renderDrawingsRef.current?.hitTest(drawing.id, x, y)
        : drawing.points.findIndex((point) => {
            const anchor = projectDrawingPoint(chart, series, point);
            return anchor && Math.hypot(x - anchor.x, y - anchor.y) <= 8;
          });
      if (index == null || (index < 0 && !editable)) continue;

      element.style.cursor = drawing.locked ? "pointer" : index < 0 ? "move"
        : drawing.position && index > 0 ? index === 3 ? "ew-resize" : "ns-resize" : "grab";
      if (activeAnchor?.id !== drawing.id || activeAnchor.index !== index) {
        setActiveAnchor({ id: drawing.id, index });
      }
      if (event.type === "pointerdown" && event.button === 0) {
        event.preventDefault();
        event.stopPropagation();
        element.focus({ preventScroll: true });
        setSelectedId(editable ? drawing.id : null);
        if (drawing.locked) return;
        anchorDragRef.current = { index, original: drawing, x, y, pointerId: event.pointerId };
        element.setPointerCapture(event.pointerId);
      }
      return;
    }

    if (event.type === "pointerdown") setSelectedId(null);
    if (activeAnchor) setActiveAnchor(null);
  };

  const handleDrawingDrag = (event: PointerEvent<HTMLDivElement>) => {
    if (tool !== "Brush" && tool !== "Measure" && !isEditorTool(tool)) return;
    // Selecting a tool only arms it. Wait for a chart anchor before previewing.
    if (event.type === "pointermove" && isEditorTool(tool) && !lineStart.current && !draft.length) return;
    const chart = chartRef.current;
    if (!chart) return;

    const element = event.currentTarget;
    const bounds = element.getBoundingClientRect();
    const x = event.clientX - bounds.left;
    const y = event.clientY - bounds.top;
    const { width, height } = chart.paneSize();
    const point = x >= 0 && x < width && y >= 0 && y < height
      ? getPoint(x, y, tool !== "Brush" && magnet)
      : null;

    // The chart's click subscription drops the second of two fast clicks.
    // Capture line anchors directly so rapid taps and dragging both work.
    if (isEditorTool(tool)) {
      if (!event.isPrimary) return;
      const count = DRAWING_POINTS[tool];
      const start = lineStart.current;
      if (event.type === "pointerdown") {
        if (!point || event.button !== 0) return;
        event.preventDefault();
        element.setPointerCapture(event.pointerId);
        element.focus({ preventScroll: true });
        if (tool === "Ghost Feed" && !draft.length) {
          const format = seriesRef.current?.options().priceFormat;
          const tick = symbol.startsWith("XAU/") ? 0.001 : format?.type === "price" ? format.minMove : 0.00001;
          setGhost(ghostInputs(renderDrawingsRef.current?.candles.recent() ?? [], tick, nextDrawingId.current));
        }
        lineStart.current = { x, y, point };
        return;
      }
      const dragged = start && !draft.length && count > 1 && Math.hypot(x - start.x, y - start.y) > 5;
      if (event.type === "pointermove") {
        if (dragged) setDraft([start.point]);
        if (dragged || draft.length) setPreviewPoint(point);
        return;
      }
      lineStart.current = null;
      setPreviewPoint(null);
      if (!point || !start || event.type !== "pointerup") return;
      if (isPositionTool(tool)) {
        const direction = tool === "Long Position" ? 1 : -1;
        const endX = x + Math.max(24, Math.min(width - x - 8, Math.max(110, width * 0.148)));
        const targetSpace = direction > 0 ? y : height - y;
        const stopSpace = height - targetSpace;
        const topPadding = width < 500 ? 90 : 36;
        const target = getPoint(endX, y - direction * Math.max(12, Math.min(targetSpace - (direction > 0 ? topPadding : 36), height * 0.276)), false);
        const stop = getPoint(endX, y + direction * Math.max(12, Math.min(stopSpace - (direction < 0 ? topPadding : 36), height * 0.106)), false);
        if (target && stop) addDrawing(tool, [point, target, stop]);
        return;
      }
      const points = dragged ? [start.point, point] : [...draft, point];
      if (tool === "Ghost Feed") {
        const last = draft.at(-1);
        const series = seriesRef.current;
        const anchor = last && series && projectDrawingPoint(chart, series, last);
        // A second click on the endpoint finishes without inserting another candle.
        if (anchor && Math.hypot(x - anchor.x, y - anchor.y) <= 5) {
          if (draft.length >= count) addDrawing(tool, draft);
        } else {
          setDraft(points);
        }
        return;
      }
      if ((tool === "Regression Trend" || tool === "Bars Pattern") && points[0].time === points[1]?.time) {
        setDraft([points[0]]);
        return;
      }
      if (points.length === count) addDrawing(tool, points);
      else setDraft(points);
      return;
    }

    if (event.type === "pointerdown") {
      if (!point || event.button !== 0) return;
      event.preventDefault();
      element.setPointerCapture(event.pointerId);
      brushRef.current = [point];
      setDraft([point]);
    } else if (element.hasPointerCapture(event.pointerId)) {
      if (point) {
        const points = tool === "Measure" ? brushRef.current.slice(0, 1) : brushRef.current;
        brushRef.current = [...points, point];
      }

      if (event.type === "pointermove") {
        setDraft(brushRef.current);
      } else {
        element.releasePointerCapture(event.pointerId);
        if (event.type === "pointerup" && brushRef.current.length >= DRAWING_POINTS[tool]) {
          addDrawing(tool, brushRef.current);
        } else {
          setDraft([]);
        }
        brushRef.current = [];
      }
    }
  };

  useEffect(() => {
    const container = chartContainerRef.current;
    if (!container) return;
    const styles = getComputedStyle(container);
    const colors = {
      background: styles.getPropertyValue("--terminal-card").trim(),
      text: styles.getPropertyValue("--terminal-muted-text").trim(),
      grid: styles.getPropertyValue("--terminal-border").trim(),
    };

    // Match the gold drawing labels without changing trade protection rounding.
    const goldPrice = new Intl.NumberFormat("en-US", { minimumFractionDigits: 3, maximumFractionDigits: 3 });
    const chart = createChart(container, {
      ...(symbol.startsWith("XAU/") && { localization: { priceFormatter: goldPrice.format } }),
      width: container.clientWidth,
      height: container.clientHeight,

      layout: {
        background: {
          color: colors.background,
        },
        textColor: colors.text,
      },

      grid: {
        vertLines: {
          color: colors.grid,
        },
        horzLines: {
          color: colors.grid,
        },
      },

      rightPriceScale: {
        borderColor: colors.grid,
      },

      timeScale: {
        borderColor: colors.grid,
        timeVisible: true,
        rightOffset: 5,
      },
    });

    chartRef.current = chart;
    const precision = symbol.endsWith("/JPY") ? 3 : symbol.startsWith("BTC/") || symbol.startsWith("XAU/") ? 2 : 5;

    const series = chart.addSeries(CandlestickSeries, {
      ...CANDLE_COLORS,
      priceFormat: {
        type: "price",
        precision,
        minMove: 10 ** -precision,
      },
    });
    seriesRef.current = series;
    renderDrawingsRef.current = createDrawingLayer(chart, series, intervalSeconds, colors.background);
    tradeLinesRef.current = createTradeLineLayer(series);
    updateChartSeries.current = createChartSeries(chart, series);

    chart.timeScale().subscribeVisibleLogicalRangeChange((range) => checkHistory(range));
    chart.subscribeClick(({ point, paneIndex }) => {
      if (point && paneIndex === 0) handleChartClick(point.x, point.y);
    });
    chart.subscribeCrosshairMove(({ point, paneIndex }) => {
      updatePreview(paneIndex === 0 ? point : undefined);
    });

    const priceScale = chart.priceScale("right");
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let zoomFrame: number | undefined;
    let lastFrame = 0;
    let pendingPixels = 0;

    const stopPriceZoom = () => {
      if (zoomFrame !== undefined) cancelAnimationFrame(zoomFrame);
      zoomFrame = undefined;
      pendingPixels = 0;
    };

    const animatePriceZoom = (now: number) => {
      zoomFrame = undefined;
      const range = priceScale.getVisibleRange();
      if (!range || range.to <= range.from) return stopPriceZoom();

      // Ease the remaining wheel input at the same rate on different refresh rates.
      const elapsed = Math.max(0, now - lastFrame);
      lastFrame = now;
      const remainder = pendingPixels * Math.exp(-elapsed / 50);
      const next = reducedMotion.matches || Math.abs(remainder) < 1 ? 0 : remainder;
      const step = pendingPixels - next;
      pendingPixels = next;

      const center = (range.from + range.to) / 2;
      const halfSpan = (range.to - range.from) / 2 * Math.pow(1.15, step / 100);
      if (!Number.isFinite(halfSpan) || (step < 0 && halfSpan < 10 ** -precision)) return stopPriceZoom();
      if (step) priceScale.setVisibleRange({ from: center - halfSpan, to: center + halfSpan });
      if (pendingPixels) zoomFrame = requestAnimationFrame(animatePriceZoom);
    };

    const zoomPriceScale = (event: WheelEvent) => {
      const unit = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 32
        : event.deltaMode === WheelEvent.DOM_DELTA_PAGE ? container.clientHeight : 1;
      if (event.ctrlKey || event.metaKey || !event.deltaY || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
      const bounds = container.getBoundingClientRect();
      if (event.clientX < bounds.right - priceScale.width() || event.clientY >= bounds.top + chart.paneSize().height) return;

      // Intercept only the price axis before the chart turns the wheel into time zoom.
      event.preventDefault();
      event.stopPropagation();
      if (event.buttons || tradeDragRef.current || anchorDragRef.current) return;

      const pixels = Math.max(-150, Math.min(150, event.deltaY * unit));
      // Reverse immediately, even if several wheel events are still easing out.
      if (pixels * pendingPixels < 0 && Math.abs(pendingPixels) > Math.abs(pixels)) pendingPixels = 0;
      pendingPixels += pixels;
      if (zoomFrame === undefined) {
        lastFrame = performance.now();
        zoomFrame = requestAnimationFrame(animatePriceZoom);
      }
    };
    container.addEventListener("wheel", zoomPriceScale, { capture: true, passive: false });
    container.addEventListener("pointerdown", stopPriceZoom, true);

    const resizeObserver = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;

      if (width > 0 && height > 0) {
        chart.resize(width, height);
      }
    });

    resizeObserver.observe(container);

    return () => {
      resizeObserver.disconnect();
      stopPriceZoom();
      container.removeEventListener("pointerdown", stopPriceZoom, true);
      container.removeEventListener("wheel", zoomPriceScale, true);
      chart.remove();
      chartRef.current = null;
      seriesRef.current = null;
      renderDrawingsRef.current = null;
      tradeLinesRef.current = null;
      const drag = tradeDragRef.current;
      tradeDragRef.current = null;
      if (drag && container.hasPointerCapture(drag.pointerId)) container.releasePointerCapture(drag.pointerId);
      container.style.cursor = "";
      updateChartSeries.current = null;
      firstTimeRef.current = undefined;
    };
  }, [symbol, theme, intervalSeconds]);

  useEffect(() => {
    const chart = chartRef.current;
    const series = seriesRef.current;
    if (!chart || !series) return;

    const candlesByTime = new Map<UTCTimestamp, ChartCandle>();

    for (const candle of candles) {
      const time = Math.floor(Date.parse(candle.date) / 1000) as UTCTimestamp;
      const { open, high, low, close } = candle;

      if (![time, open, high, low, close].every(Number.isFinite)) continue;

      candlesByTime.set(time, { time, open, high, low, close, volume: candle.volume });
    }

    const chartCandles = [...candlesByTime.values()].sort(
      (first, second) => first.time - second.time,
    );

    const scale = chart.timeScale();
    const range = scale.getVisibleLogicalRange();
    const previousFirstTime = firstTimeRef.current;
    const firstTime = chartCandles[0]?.time;
    updatingDataRef.current = true;
    try {
      renderDrawingsRef.current?.candles.set(chartCandles);
      series.setData(chartCandles);
      updateChartSeries.current?.(chartCandles, settings);

      if (firstTime !== undefined && previousFirstTime === undefined) {
        scale.setVisibleLogicalRange({ from: Math.max(0, chartCandles.length - 100), to: chartCandles.length + 4 });
      } else if (range && firstTime !== undefined && previousFirstTime !== undefined && firstTime < previousFirstTime) {
        const prepended = chartCandles.findIndex(({ time }) => time === previousFirstTime);
        if (prepended > 0) {
          scale.setVisibleLogicalRange({ from: range.from + prepended, to: range.to + prepended });
        }
      }

      firstTimeRef.current = firstTime;
    } finally {
      updatingDataRef.current = false;
    }
  }, [symbol, theme, candles, settings]);

  useEffect(() => {
    const scale = chartRef.current?.timeScale();
    if (!scale || !navigation) return;

    const toChartTime = (time: number) => Math.floor(time / 1000) as UTCTimestamp;
    updatingDataRef.current = true;
    try {
      if (navigation.type === "all") {
        scale.fitContent();
      } else if (navigation.type === "date") {
        const index = scale.timeToIndex(toChartTime(navigation.time), true);
        const visibleRange = scale.getVisibleLogicalRange();
        if (index === null || !visibleRange) return;

        const halfWidth = (visibleRange.to - visibleRange.from) / 2;
        scale.setVisibleLogicalRange({ from: index - halfWidth, to: index + halfWidth });
      } else {
        const from = scale.timeToIndex(toChartTime(navigation.from), true);
        const endTime = toChartTime(navigation.to);
        const endIndex = scale.timeToIndex(endTime, true);
        if (from === null || endIndex === null) return;

        const endBar = seriesRef.current?.dataByIndex(endIndex);
        const to = typeof endBar?.time === "number" && endBar.time > endTime ? endIndex - 1 : endIndex;

        scale.setVisibleLogicalRange({ from: from === to ? from - 1 : from, to: to + 0.5 });
      }
    } finally {
      updatingDataRef.current = false;
    }
  }, [navigation, theme]);

  useEffect(() => {
    tradeLinesRef.current?.setPositions(symbol, positions);
  }, [positions, symbol, theme]);

  useEffect(() => {
    const allowPan = tool !== "Brush" && tool !== "Measure" && !isEditorTool(tool);
    chartRef.current?.applyOptions({
      crosshair: { mode: magnet ? CrosshairMode.MagnetOHLC : CrosshairMode.Normal },
      handleScroll: {
        pressedMouseMove: allowPan,
        horzTouchDrag: allowPan,
        vertTouchDrag: allowPan,
      },
    });
  }, [theme, magnet, tool]);

  useEffect(() => {
    const visible = hidden ? [] : drawings.map(drawing => ({
      ...drawing,
      selected: !locked && selectedId === drawing.id,
      activeAnchor: !locked && !drawing.locked && activeAnchor?.id === drawing.id ? activeAnchor.index : undefined,
    }));
    const points = previewPoint ? [...draft, previewPoint] : draft;
    const preview = tool !== "Cross" && draft.length
      ? [{ id: -1, tool, points, ghost: tool === "Ghost Feed" ? ghost : undefined, style: isProjectionTool(tool) ? projectionStyle : undefined }] : [];
    renderDrawingsRef.current?.render([...visible, ...preview, ...(measurement ? [measurement] : [])]);
  }, [theme, hidden, locked, selectedId, activeAnchor, drawings, tool, draft, ghost, previewPoint, measurement, projectionStyle]);

  const selected = !locked && !hidden && drawings.find(d => d.id === selectedId);
  const editorDrawing = selected || ((projectionOpen || isProjectionTool(tool)) && {
    id: -1, tool: "Long Position" as const, points: [], style: projectionStyle,
  });
  function removeSelected() {
    if (!selected || selected.locked) return;
    setDrawings(current => current.filter(d => d.id !== selectedId));
    setSelectedId(null);
    setActiveAnchor(null);
  }

  function duplicateSelected() {
    const chart = chartRef.current;
    const series = seriesRef.current;
    if (!chart || !series || !selected) return;
    const points = selected.points.map(point => {
      const p = projectDrawingPoint(chart, series, point);
      return p && getPoint(p.x + 24, p.y - 24, false);
    });
    if (!points.every(p => p !== null)) return;
    const copy = { ...selected, id: nextDrawingId.current++, points, locked: false };
    setDrawings(current => [...current, copy]);
    setSelectedId(copy.id);
  }

  return (
    <>
      <ChartToolbar
        active={{
          [tool]: true,
          "Magnet Mode": magnet,
          "Keep drawing": keepDrawing,
          "Lock all drawings": locked,
          "Hide all drawings": hidden,
          "Show Object Tree": showObjects,
        }}
        locked={locked}
        onAction={selectTool}
        onProjectionOpen={setProjectionOpen}
      />

      <div className="chart-plot" onKeyDown={(event) => {
        if (event.key === "Escape") selectTool("Cross");
        if (tool === "Ghost Feed" && event.target === chartContainerRef.current && !lineStart.current) {
          if (event.key === "Enter" && draft.length >= DRAWING_POINTS[tool]) addDrawing(tool, draft);
          if (event.key === "Backspace" && draft.length) {
            event.preventDefault();
            undoGhostPoint();
          }
        }
        if (event.key === "Delete" && selected && event.target === chartContainerRef.current) removeSelected();
      }}>
        <div
          ref={chartContainerRef}
          className={`trading-chart ${tool === "Brush" || tool === "Measure" || isEditorTool(tool) ? "touch-none" : ""}`}
          tabIndex={0}
          aria-label="Market chart"
          onPointerDownCapture={handleAnchorPointer}
          onPointerMoveCapture={handleAnchorPointer}
          onPointerUpCapture={handleAnchorPointer}
          onPointerCancelCapture={handleAnchorPointer}
          onLostPointerCapture={(event) => {
            lineStart.current = null;
            if (anchorDragRef.current?.pointerId === event.pointerId) anchorDragRef.current = null;
            if (tradeDragRef.current) handleAnchorPointer(event);
          }}
          onPointerLeave={(event) => {
            if (!tradeDragRef.current) event.currentTarget.style.cursor = "";
            if (isEditorTool(tool)) setPreviewPoint(null);
            setActiveAnchor(null);
          }}
          onPointerDown={handleDrawingDrag}
          onPointerMove={handleDrawingDrag}
          onPointerUp={handleDrawingDrag}
          onPointerCancel={handleDrawingDrag}
        />
        {children}
        <IndicatorLegend settings={settings} onChange={onSettingsChange} />
        {editorDrawing && (
          <LineToolEditor
            drawing={editorDrawing}
            onChange={patch => {
              if (editorDrawing.id < 0) setProjectionStyle(patch.style);
              else setDrawings(current => current.map(d => d.id === selectedId ? { ...d, ...patch } : d));
            }}
            onDuplicate={duplicateSelected}
            onRemove={removeSelected}
            onClose={() => setSelectedId(null)}
          />
        )}

        {tool === "Ghost Feed" ? (
          <div className="ghost-actions" role="group" aria-label="Ghost Feed drawing">
            <span>{!draft.length ? "Click to start" : draft.length === 1 ? "Click to add points" : "Double-click to finish"}</span>
            {!!draft.length && <button type="button" onClick={undoGhostPoint} title="Undo last point (Backspace)">Undo</button>}
            {draft.length >= DRAWING_POINTS[tool] && (
              <button type="button" onClick={() => addDrawing(tool, draft)} title="Finish Ghost Feed (Enter)">Finish</button>
            )}
            <button type="button" aria-label="Cancel Ghost Feed" title="Cancel (Esc)" onClick={() => selectTool("Cross")}>×</button>
          </div>
        ) : tool !== "Cross" && (
          <p className="pointer-events-none absolute right-16 top-2 rounded bg-[var(--terminal-card)] p-1 text-xs text-[var(--terminal-text)]">
            {tool === "Brush" || tool === "Measure"
              ? tool === "Brush" ? "Drag to draw" : "Drag to measure"
              : isPositionTool(tool)
                ? "Click to place the entry. Drag the anchors to adjust."
                : `${tool} · Point ${draft.length + 1} of ${DRAWING_POINTS[tool]}`}
          </p>
        )}

        {showObjects && (
          <aside
            aria-label="Chart drawings"
            className="absolute right-16 top-2 z-10 max-h-[80%] min-w-36 overflow-auto rounded border border-[var(--terminal-border)] bg-[var(--terminal-card)] p-2 text-xs text-[var(--terminal-text)]"
          >
            {drawings.length === 0 && <p>No drawings</p>}
            {drawings.map(({ id, tool, text, locked: itemLocked }) => (
              <div key={id} className="flex items-center justify-between gap-2 py-1">
                <span>{text ?? tool}</span>
                <Button variant="unstyled"
                  type="button"
                  className="disabled:opacity-40"
                  aria-label={`Remove ${text ?? tool}`}
                  disabled={locked || itemLocked}
                  onClick={() => setDrawings((current) => current.filter((drawing) => drawing.id !== id))}
                >
                  Remove
                </Button>
              </div>
            ))}
          </aside>
        )}
      </div>
    </>
  );
}
