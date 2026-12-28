import { Button } from "@/src/components/ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/src/components/ui/tooltip";
import { ChevronsRight } from "lucide-react";
import { useImperativeHandle, useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import type { PointerEvent, ReactNode, Ref } from "react";
import { CandlestickSeries, createChart, CrosshairMode, MismatchDirection } from "lightweight-charts";
import type { CandlestickData, IChartApi, IPaneApi, ISeriesApi, LogicalRange, Time, UTCTimestamp } from "lightweight-charts";
import type { Trade, ChangePendingOrder, ChangeProtection, PendingTradeOrder } from "@/src/services/api/trade/trade.types";
import { isViewMode } from "@/src/services/api/core/client";
import type { EstimateAccount } from "@/src/terminal/order-panel/protectionEstimate";
import ModifyPosition, { type PositionEdit } from "@/src/terminal/order-panel/ModifyPosition";
import ModifyPendingOrder from "@/src/terminal/order-panel/ModifyPendingOrder";
import type { MarketQuotes } from "@/src/types/market";
import { toChartCandles, type MarketCandle } from "../utils/liveCandles";
import { useVolume24h } from "./useVolume24h";
import type { Theme } from "@/src/terminal/hooks/useTheme";
import { protectionFormat, type OrderDraft, type PendingEdit } from "@/src/terminal/order-panel/useOrderDraft";
import OrderPreview from "./OrderPreview";
import { AlertLines } from "@/src/terminal/alerts/components/ChartAlerts";
import { useScripts } from "@/src/terminal/scripts/ScriptWorkspace";
import { usePreferences } from "@/src/terminal/settings/useTerminalSettings";
import { chartDate } from "@/src/terminal/settings/preferences";
import { TickMarkType } from "lightweight-charts";
import IndicatorLegend from "./IndicatorLegend";
import ChartContextMenu, { type ChartTarget } from "./ChartContextMenu";
import type { ChartDisplay } from "@/src/terminal/layout/workspaceLayouts";
import PriceScaleMenu from "./PriceScaleMenu";
import PriceActions from "./PriceActions";
import { usePriceScale } from "./usePriceScale";
import { useAreaZoom } from "./useAreaZoom";
import { useScaleLines } from "./useScaleLines";
import ChartToolbar from "./ChartToolbar";
import type { ChartMarker } from "../constants/chartMarkers";
import { MarkerPreview } from "./ChartMarkerMenu";
import ChartHeader from "./ChartHeader";
import { renkoBricks } from "../utils/renko";
import {
  ATR_PERIOD, LINE_BREAK_COUNT, PNF_REVERSAL, atrBoxSize, kagi, lineBreak, pointFigure, priceChartType, reversalAtr,
} from "../utils/pricePatterns";
import { setPriceTimeline } from "../utils/priceTimeline";
import type { CursorMode } from "./CursorMenu";
import { useCursorGestures } from "./useCursorGestures";
import { Textarea } from "@/src/components/ui/textarea";
import ChartTableEditor from "./ChartTableEditor";
import { chartTextStyle, hasInlineContent, isInlineAnnotation, resizeTable, resizeTableBox, tableCellAt, tableStyle } from "../utils/annotations";
import AnnotationDialog from "./AnnotationDialog";
import LineToolEditor from "./LineToolEditor";
import { CANDLE_COLORS } from "../constants/chart";
import ChartObjectTree from "./ChartObjectTree";
import { historyNeeded } from "../utils/indicatorHistory";
import { fetchMarketHistory } from "@/src/terminal/utils/fetchMarketHistory";
import { DRAWING_POINTS, isAnnotationTool, isFreehand, isShapeTool, isOpenEnded, isCycleTool, isPatternTool, isEditorTool, isPositionTool, isProjectionTool } from "../constants/chartDrawings";
import type { ChartCandle, ChartSettings } from "../types/chart";
import type { ChartView } from "@/src/terminal/layout/ChartTemplates";
import type { ChartDrawing, DrawingPoint, DrawingTool, MagnetStrength, ToolbarAction } from "../types/chartDrawings";
import type { ChartNavigation } from "../utils/chartNavigation";
import type { ChartViewport } from "@/src/services/api/chart-settings/chart-settings.types";
import type { ScaleOptions } from "../utils/priceScale";
import { createTimeScroll, readChartViewport, restoreChartViewport } from "../utils/chartViewport";
import { squareCorner } from "../utils/fibGannDrawings";
import { usesPatternBadges } from "../utils/patternDrawings";
import { createDrawingLayer, moveDrawingAnchor, projectDrawingPoint } from "../utils/chartDrawings";
import { hitMarker, resizeMarker } from "../utils/markerDrawing";
import { attachCandleCountdown } from "../utils/countdownAxis";
import { createChartSeries } from "../utils/chartSeries";
import { ghostInputs } from "../utils/ghostFeed";
import { DEFAULT_POSITION, updatePositionExits } from "../utils/positionDrawing";
import { createTradeLineLayer } from "../utils/tradeLines";
import type { TradeLineDrag } from "../utils/tradeLines";
import { type useChartDrawings, useChartPreference } from "../useChartStorage";

function isCandlestick(bar: { time: Time }): bar is CandlestickData {
  return "open" in bar;
}

function chartPrecision(symbol: string) {
  return symbol.endsWith("/JPY") ? 3 : symbol.startsWith("BTC/") || symbol.startsWith("XAU/") ? 2 : 5;
}

type PriceChart = ReturnType<typeof priceChartType>;

function initialRange(count: number, width: number, style: PriceChart) {
  if (!style) return { from: Math.max(0, count - 100), to: count + 4 };
  const spacing = { kagi: 11.5, renko: 8, lineBreak: 6, pointFigure: 16 }[style];
  const columns = Math.max(10, width / spacing);
  const to = count + columns * (style === "lineBreak" || style === "pointFigure" ? 0.15 : 0.2);
  return { from: to - columns, to };
}

export type ChartHandle = { download: () => void; previousRange: () => void; captureViewport: () => void; captureView: () => ChartView };

type TradingChartProps = {
  displaySymbol: string;
  timeframe: string;
  showPrices: boolean;
  chartDisplay: ChartDisplay;
  onCountdown: (checked: boolean) => void;
  priceSource: "bid" | "ask";
  scaleOptions: ScaleOptions;
  scaleRatio: number | null;
  onScaleOptions: (options: ScaleOptions) => void;
  onScaleRatio: (ratio: number | null) => void;
  initialViewport?: ChartViewport;
  onViewportChange: (viewport: ChartViewport, interacted: boolean) => void;
  onPriceAlert?: (price: number) => void;
  onOrderPanel?: () => void;
  ref: Ref<ChartHandle>;
  drawingState: ReturnType<typeof useChartDrawings>;
  initialView?: ChartView;
  accountId?: string;
  intervalSeconds: number;
  symbol: string;
  theme: Theme;
  candles: MarketCandle[];
  settings: ChartSettings;
  onOpenSettings: () => void;
  onOpenScript: (id: string) => void;
  onSettingsChange: (settings: ChartSettings) => void;
  navigation?: ChartNavigation;
  order?: OrderDraft;
  account: EstimateAccount;
  quotes: MarketQuotes;
  positions: ReadonlyMap<string, Trade>;
  pendingOrders: readonly PendingTradeOrder[];
  onChangeProtection: ChangeProtection;
  onChangePending: ChangePendingOrder;
  onCloseTrade?: (tradeId: string, orderType?: "market" | "pending") => void;
  onLoadOlder: () => void;
  children: ReactNode;
};

export default function TradingChart({
  displaySymbol,
  timeframe,
  showPrices,
  chartDisplay,
  onCountdown,
  priceSource,
  scaleOptions,
  scaleRatio,
  onScaleOptions,
  onScaleRatio,
  initialViewport,
  onViewportChange,
  onPriceAlert,
  onOrderPanel,
  ref,
  drawingState,
  initialView,
  accountId,
  intervalSeconds,
  symbol,
  theme,
  candles,
  settings,
  onSettingsChange,
  onOpenSettings,
  onOpenScript,
  navigation,
  order,
  positions,
  pendingOrders,
  onChangePending,
  account,
  quotes,
  onChangeProtection,
  onCloseTrade,
  onLoadOlder,
  children,
}: TradingChartProps) {
  const scripts = useScripts();
  const { prefs } = usePreferences();
  const { alignment, levels, positions: showPositions, offset } = prefs;
  const scaleTrigger = useRef<HTMLButtonElement>(null);
  const plusTrigger = useRef<HTMLButtonElement>(null);
  const plusY = useRef<number | null>(null);
  const plusFrame = useRef(0);
  const applied = scripts.applied;
  const chartContainerRef = useRef<HTMLDivElement>(null);
  const latestButtonRef = useRef<HTMLDivElement>(null);
  const [nearLatestButton, setNearLatestButton] = useState(false);
  const [hasNewerBars, setHasNewerBars] = useState(false);
  const volumeLegend = useRef<HTMLUListElement>(null);
  const volumePane = useRef<IPaneApi<Time> | undefined>(undefined);
  const pricePlots = useRef<ISeriesApi<"Line" | "Histogram">[]>([]);
  const chartRef = useRef<IChartApi | null>(null);
  const lastViewport = useRef(initialViewport);
  const viewportFrame = useRef(0);
  const viewportChanged = useRef(false);
  const latestScrollFrame = useRef(0);
  const timeScroll = useRef<ReturnType<typeof createTimeScroll> | null>(null);

  function publishViewport(interacted: boolean) {
    const chart = chartRef.current;
    const series = seriesRef.current;
    if (!chart || !series) return;
    const view = readChartViewport(chart, series);
    if (!view) return;
    lastViewport.current = view;
    onViewportChange(view, interacted);
  }

  function queueViewport(interacted: boolean) {
    if (latestScrollFrame.current) return;
    viewportChanged.current ||= interacted;
    cancelAnimationFrame(viewportFrame.current);
    viewportFrame.current = requestAnimationFrame(() => {
      viewportFrame.current = 0;
      publishViewport(viewportChanged.current);
      viewportChanged.current = false;
    });
  }

  function stopChartScroll() {
    timeScroll.current?.stop();
    if (!latestScrollFrame.current) return;
    cancelAnimationFrame(latestScrollFrame.current);
    latestScrollFrame.current = 0;
    queueViewport(true);
  }

  const queueViewportFromChart = useEffectEvent(queueViewport);
  const stopScrollFromChart = useEffectEvent(stopChartScroll);
  const publishPendingViewport = useEffectEvent(() => {
    if (!viewportChanged.current) return;
    publishViewport(true);
    viewportChanged.current = false;
  });

  useImperativeHandle(ref, () => ({
    captureView() {
      const chart = chartRef.current;
      const series = seriesRef.current;
      const viewport = chart && series ? readChartViewport(chart, series) : lastViewport.current;
      return { viewport, hidden, indicatorsHidden, marksHidden, pointer, values, magnet, magnetStrength, snapIndicators, keepDrawing };
    },
    captureViewport() {
      queueViewport(false);
    },
    previousRange() {
      stopChartScroll();
      const scale = chartRef.current?.timeScale();
      const range = scale?.getVisibleLogicalRange();
      if (!scale || !range) return;
      const width = range.to - range.from;
      const from = Math.max(0, range.from - width);
      scale.setVisibleLogicalRange({ from, to: from + width });
      queueViewport(true);
    },
    download() {
      const canvas = chartRef.current?.takeScreenshot();
      if (!canvas) return;
      const link = document.createElement("a");
      link.download = symbol.replace("/", "-") + ".png";
      link.href = canvas.toDataURL();
      link.click();
    },
  }));
  const countdownRef = useRef<HTMLSpanElement>(null);
  const seriesRef = useRef<ISeriesApi<"Candlestick"> | null>(null);
  const updateChartSeries = useRef<ReturnType<typeof createChartSeries> | null>(null);
  const firstTimeRef = useRef<UTCTimestamp | undefined>(undefined);
  const previousPriceChart = useRef<PriceChart>(undefined);
  const updatingDataRef = useRef(false);
  const renderDrawingsRef = useRef<ReturnType<typeof createDrawingLayer> | null>(null);
  const syncDraft = useRef<() => void>(null);
  const syncAlerts = useRef<() => void>(null);
  const tradeLinesRef = useRef<ReturnType<typeof createTradeLineLayer> | null>(null);
  const tradeDragRef = useRef<TradeLineDrag | null>(null);
  const badgePressRef = useRef<{
    action: "edit" | "close" | "cancel"; tradeId: string; pointerId: number; x: number; y: number;
  } | null>(null);
  const lastCloseTime = useRef(-Infinity);
  const [edit, setEdit] = useState<PositionEdit | null>(null);
  const [proposed, setProposed] = useState<Pick<Trade, "stop_loss" | "take_profit"> | null>(null);
  const editing = edit && positions.get(edit.trade.id);
  if (edit && !editing) setEdit(null);
  const [pendingEdit, setPendingEdit] = useState<PendingEdit | null>(null);
  const [pendingPreview, setPendingPreview] = useState<PendingTradeOrder | null>(null);
  const findPending = (id: string) => pendingOrders.find(item =>
    item.id === id && item.account_id === accountId && item.status === "pending");
  const editingPending = pendingEdit && findPending(pendingEdit.order.id);
  if (pendingEdit && !editingPending) setPendingEdit(null);
  const {
    drawings, setDrawings, selectedId, setSelectedId, nextDrawingId, recordMove, restoreMove,
    ready: drawingsReady, error: drawingsError, retry: retryDrawings,
  } = drawingState;
  const brushRef = useRef<DrawingPoint[]>([]);
  const lineStart = useRef<{ x: number; y: number; point: DrawingPoint } | null>(null);
  const [tool, setTool] = useState<DrawingTool | "Cross">("Cross");
  const zoom = useAreaZoom(chartRef, seriesRef, `${symbol}:${timeframe}:${settings.type}:${scaleOptions.mode}`,
    () => queueViewport(true));
  const { setNormalRange, trackRange } = zoom;
  const [marker, setMarker] = useState<ChartMarker>();
  const [pointer, setPointer] = useChartPreference("woxb.chart.cursor", "Cross", initialView?.pointer);
  const [values, setValues] = useChartPreference("woxb.chart.cursorValues", "on", initialView?.values);
  const [erasing, setErasing] = useState(false);
  const mode: CursorMode = erasing ? "Eraser" : pointer === "Dot" || pointer === "Arrow" || pointer === "Demonstration"
    ? pointer : "Cross";
  const cursorMode = tool === "Cross" && !zoom.active ? mode : "Cross";
  const showValues = tool === "Cross" && !zoom.active && !erasing && values === "on";
  const [draft, setDraft] = useState<DrawingPoint[]>([]);
  const [ghost, setGhost] = useState<ChartDrawing["ghost"]>();
  const [previewPoint, setPreviewPoint] = useState<DrawingPoint | null>(null);
  const [measurement, setMeasurement] = useState<ChartDrawing | null>(null);
  const [activeAnchor, setActiveAnchor] = useState<{ id: number; index: number } | null>(null);
  const anchorDragRef = useRef<{
    index: number; original: ChartDrawing; x: number; y: number; pointerId: number;
    tableOrigin?: { x: number; y: number };
  } | null>(null);
  const [magnet, setMagnet] = useState(initialView?.magnet ?? false);
  const [magnetPreference, setMagnetPreference] = useChartPreference("woxb.chart.magnetStrength", "Strong", initialView?.magnetStrength);
  const [snapIndicators, setSnapIndicators] = useChartPreference("woxb.chart.snapIndicators", "off", initialView?.snapIndicators);
  const magnetStrength = magnetPreference === "Weak" ? "Weak" : "Strong";
  const [invertMagnet, setInvertMagnet] = useState(false);

  function snapMode(event?: { ctrlKey: boolean; metaKey: boolean }): MagnetStrength | false {
    if (event?.ctrlKey || event?.metaKey) return magnet ? false : "Strong";
    return magnet && magnetStrength;
  }
  const [keepDrawing, setKeepDrawing] = useState(initialView?.keepDrawing ?? false);
  const { drawings: locked, indicators: indicatorsLocked } = scripts.chartLocks;
  const [hidden, setHidden] = useState(initialView?.hidden ?? false);
  const [indicatorsHidden, setIndicatorsHidden] = useState(initialView?.indicatorsHidden ?? false);
  const indicatorCount = settings.indicators.length + applied.length + scripts.pineIndicators.length;
  const removableCount = locked || !drawingsReady ? 0 : drawings.filter(d => !d.locked).length;
  const plotSettings = useMemo(() => indicatorsHidden ? { ...settings, indicators: [] } : settings,
    [settings, indicatorsHidden]);

  function removeIndicators() {
    if (indicatorsLocked) return;
    if (scripts.hasCustomIndicators) scripts.remove();
    onSettingsChange({ ...settings, indicators: [], hiddenIndicators: [] });
    setIndicatorsHidden(false);
  }
  const [marksHidden, setMarksHidden] = useState(initialView?.marksHidden ?? false);
  const [cursorTime, setCursorTime] = useState<DrawingPoint | null>(null);
  const copied = useRef<{ text: string; drawing: ChartDrawing } | null>(null);
  const pastePoint = useRef<{ x: number; y: number } | null>(null);
  const textInput = useRef<HTMLTextAreaElement>(null);
  const tableInput = useRef<HTMLDivElement>(null);
  const focusedCell = useRef<HTMLInputElement>(null);
  const [initialCell, setInitialCell] = useState(0);
  const [inlineDraft, setInlineDraft] = useState<ChartDrawing | null>(null);
  const [annotation, setAnnotation] = useState<ChartDrawing | null>(null);
  const [showObjects, setShowObjects] = useState(false);
  const [projectionOpen, setProjectionOpen] = useState(false);
  const [projectionStyle, setProjectionStyle] = useState<ChartDrawing["style"]>();

  // A hidden palette must not leave an invisible drawing or eraser tool active.
  if (!chartDisplay.toolbar && (tool !== "Cross" || erasing || projectionOpen || zoom.active)) {
    zoom.setActive(null);
    setTool("Cross");
    setErasing(false);
    setProjectionOpen(false);
    setDraft([]);
    setPreviewPoint(null);
    setMeasurement(null);
  }

  const checkHistory = useEffectEvent((range: LogicalRange | null) => {
    if (!range || updatingDataRef.current) return;

    const bars = seriesRef.current?.barsInLogicalRange(range);
    if (bars && bars.barsBefore < 25) onLoadOlder();
  });

  const addDrawing = (drawingTool: DrawingTool, points: DrawingPoint[], extra: Pick<ChartDrawing, "text" | "closed" | "marker"> = {}) => {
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
    const drawing: ChartDrawing = { id, tool: drawingTool, points, ...extra, pattern, style };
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
      setHidden(false);
      setDrawings((current) => [...current, drawing]);
      if ((isEditorTool(drawingTool) || drawing.marker) && !keepDrawing) setSelectedId(id);
    }
    setDraft([]);
    setPreviewPoint(null);
    if (!keepDrawing || drawingTool === "Measure") setTool("Cross");
  };

  function focusInlineEditor() {
    const input = textInput.current ?? (focusedCell.current?.isConnected
      ? focusedCell.current : tableInput.current?.querySelector("input"));
    input?.focus({ preventScroll: true });
  }

  function finishInlineEdit(next = inlineDraft) {
    setInlineDraft(null);
    if (!next || !hasInlineContent(next)) {
      setSelectedId(null);
      return;
    }
    setDrawings(current => current.some(d => d.id === next.id)
      ? current.map(d => d.id === next.id ? next : d)
      : [...current, next]);
  }

  function closeInlineEditor(cancel: boolean) {
    if (cancel) {
      setInlineDraft(null);
      setSelectedId(null);
    } else finishInlineEdit();
    chartContainerRef.current?.focus({ preventScroll: true });
  }

  const commitOutside = useEffectEvent((event: globalThis.PointerEvent) => {
    const target = event.target;
    if (annotation || !(target instanceof Element) || target === textInput.current || tableInput.current?.contains(target) ||
      target.closest('.line-editor, .line-editor-popover, [role="listbox"]')) return;
    finishInlineEdit();
    setSelectedId(null);
  });
  const typing = !!inlineDraft;
  useEffect(() => {
    if (!typing) return;
    const outside = (event: globalThis.PointerEvent) => commitOutside(event);
    document.addEventListener("pointerdown", outside, true);
    return () => document.removeEventListener("pointerdown", outside, true);
  }, [typing]);

  const undoDrawingPoint = () => {
    setDraft(current => current.slice(0, -1));
    setPreviewPoint(null);
    chartContainerRef.current?.focus({ preventScroll: true });
  };

  const selectTool = (action: ToolbarAction, nextCursor?: CursorMode) => {
    if (!drawingsReady && (Object.hasOwn(DRAWING_POINTS, action) || action === "Remove drawings")) return;
    if (tradeDragRef.current || anchorDragRef.current || brushRef.current.length || lineStart.current) return;
    if (action === "Magnet Mode") {
      setMagnet(current => !current);
      return;
    }
    setSelectedId(null);
    switch (action) {
      case "Keep drawing":
        setKeepDrawing((current) => !current);
        return;
      case "Lock all drawings":
        scripts.setChartLocks(current => ({ ...current, drawings: !current.drawings }));
        setActiveAnchor(null);
        return;
      case "Lock indicators":
        scripts.setChartLocks(current => ({ ...current, indicators: !current.indicators }));
        return;
      case "Lock all":
        scripts.setChartLocks(current => {
          const lock = !(current.drawings && current.indicators);
          return { drawings: lock, indicators: lock };
        });
        setActiveAnchor(null);
        return;
      case "Hide all drawings":
        setHidden((current) => !current);
        setActiveAnchor(null);
        return;
      case "Remove drawings":
        if (!locked) {
          setDrawings(current => current.filter(d => d.locked));
          setMeasurement(null);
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
        setErasing(nextCursor === "Eraser");
        if (nextCursor && nextCursor !== "Eraser") setPointer(nextCursor);
        if (action === "Zoom In" || action === "Zoom Out") {
          zoom.setActive(zoom.active === action ? null : action);
          setTool("Cross");
        } else {
          zoom.setActive(null);
          setTool(action);
        }
        chartContainerRef.current?.focus({ preventScroll: true });
    }
  };

  const getPoint = (x: number, y: number, snap: MagnetStrength | false, measure = false) => {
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
      // Compare screen distances so log and inverted scales also snap visually.
      let distance = snap === "Strong" ? Infinity : 12;
      let nearest: number | undefined;
      const candidates = [bar.open, bar.high, bar.low, bar.close];
      if (snapIndicators === "on" && !indicatorsHidden) {
        for (const plot of pricePlots.current) {
          const sample = plot.dataByIndex(index);
          if (sample && sample.time === time && "value" in sample && Number.isFinite(sample.value)) {
            candidates.push(sample.value);
          }
        }
      }
      for (const value of candidates) {
        const screenY = series.priceToCoordinate(value);
        if (screenY !== null && Math.abs(screenY - y) <= distance) {
          nearest = value;
          distance = Math.abs(screenY - y);
        }
      }
      if (nearest !== undefined) return { time, price: nearest, barOffset: 0 };
    }

    const offset = (x - anchor) / barSpacing;
    return { time, price, barOffset: measure ? Math.round(offset) : offset };
  };

  const handleChartClick = useEffectEvent((x: number, y: number, event?: { ctrlKey: boolean; metaKey: boolean }) => {
    if (tool !== "Icon" || !marker) return;
    const point = getPoint(x, y, snapMode(event));
    if (!point) return;
    addDrawing(tool, [point], { text: marker.text, marker: marker.kind });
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
      const badge = inPane ? layer.badgeAt(x, y) : undefined;
      if (event.type === "pointermove" && element.title !== (badge?.title ?? "")) element.title = badge?.title ?? "";
      const press = badgePressRef.current;
      if (press) {
        event.preventDefault();
        event.stopPropagation();
        if (press.pointerId !== event.pointerId) {
          badgePressRef.current = null;
          return true;
        }
        // A drag or a different position moving under the pointer cancels the click.
        const sameTarget = badge?.tradeId === press.tradeId && badge.action === press.action
          && Math.hypot(x - press.x, y - press.y) <= 5;
        if (event.type === "pointermove" && sameTarget) return true;
        badgePressRef.current = null;
        if (event.type !== "pointerup" || event.button !== 0 || !sameTarget || edit || pendingEdit) return true;
        if (press.action === "cancel") {
          if (onCloseTrade && findPending(press.tradeId)) {
            lastCloseTime.current = event.timeStamp;
            onCloseTrade(press.tradeId, "pending");
          }
          return true;
        }
        const trade = positions.get(press.tradeId);
        if (!trade) return true;
        if (press.action === "edit") {
          setProposed(null);
          setEdit({ trade, level: "take_profit" });
        } else if (onCloseTrade) {
          lastCloseTime.current = event.timeStamp;
          onCloseTrade(press.tradeId);
        }
        return true;
      }
      if (badge?.action) {
        const { action, tradeId } = badge;
        const enabled = !edit && !pendingEdit && (action === "cancel" ? !!findPending(tradeId) : positions.has(tradeId))
          && (action === "edit" ? !!accountId : !!onCloseTrade);
        element.style.cursor = enabled ? "pointer" : "default";
        if (event.type === "pointerdown" && event.isPrimary && event.button === 0) {
          event.preventDefault();
          event.stopPropagation();
          // A double click must not close another position underneath the first.
          if (enabled && event.timeStamp - lastCloseTime.current > 500) {
            element.setPointerCapture(event.pointerId);
            badgePressRef.current = { action, tradeId, pointerId: event.pointerId, x, y };
          }
        }
        return true;
      }
      if (badge?.toggle) {
        element.style.cursor = "pointer";
        if (event.type === "pointerdown" && event.button === 0) {
          event.preventDefault();
          event.stopPropagation();
          layer.toggleBadge(badge.key);
        }
        return true;
      }
      const line = inPane && !edit && !pendingEdit ? layer.findDraggable(x, y) : null;
      if (event.type === "pointermove") {
        element.style.cursor = line ? "ns-resize" : "";
        return false;
      }
      if (event.type !== "pointerdown" || event.button !== 0 || !event.isPrimary || !line) return false;
      if ("order" in line ? !findPending(line.order.id) : !positions.has(line.tradeId)) return false;
      if (event.timeStamp - lastCloseTime.current <= 500) return true;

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
    const precision = symbol.startsWith("XAU/") ? 3 : format.type === "price" ? format.precision : 8;
    const price = rawPrice === null ? NaN : Number(rawPrice.toFixed(precision));
    const { line } = drag;
    const valid = Number.isFinite(price) && price > 0
      && ("order" in line ? !!findPending(line.order.id) : positions.has(line.tradeId));

    if (event.type === "pointermove") {
      if (drag.moved && valid) layer.setPreview({ ...drag.line, price });
      return true;
    }

    tradeDragRef.current = null;
    element.style.cursor = "";
    if (element.hasPointerCapture(event.pointerId)) element.releasePointerCapture(event.pointerId);
    chart.applyOptions({ handleScroll: { pressedMouseMove: true, horzTouchDrag: true, vertTouchDrag: true } });

    layer.setPreview(null);
    if (event.type === "pointerup" && valid && (!drag.moved || price !== drag.line.price)) {
      if ("order" in line) {
        setPendingPreview(null);
        setPendingEdit({ order: line.order, level: line.level ?? "entry_price", price: drag.moved ? price : undefined });
      } else {
        setProposed(null);
        setEdit({ trade: line.trade, level: line.level, price: drag.moved ? price : undefined });
      }
    }
    return true;
  }

  const handleAnchorPointer = (event: PointerEvent<HTMLDivElement>) => {
    if (zoom.active) return zoom.handlePointer(event);
    if (event.button === 2 && event.type !== "pointermove") return;
    const chart = chartRef.current;
    const series = seriesRef.current;
    if (!chart || !series || (tool !== "Cross" && !tradeDragRef.current)) return;
    if (event.type === "pointerdown" && measurement) setMeasurement(null);

    const element = event.currentTarget;
    const bounds = element.getBoundingClientRect();
    const x = event.clientX - bounds.left - chart.priceScale("left").width();
    const y = event.clientY - bounds.top;
    const drag = anchorDragRef.current;
    if (!drag && !tradeDragRef.current && !badgePressRef.current) {
      if (event.type === "pointerdown" && event.isPrimary && event.button === 0 && event.shiftKey
        && !erasing && !event.altKey && chartDisplay.toolbar && !inlineDraft) {
        const { width, height } = chart.paneSize();
        if (x < 0 || y < 0 || x >= width || y >= height) return;
        const point = getPoint(x, y, snapMode(event), true);
        if (!point) return;
        event.preventDefault();
        event.stopPropagation();
        element.setPointerCapture(event.pointerId);
        setSelectedId(null);
        setActiveAnchor(null);
        setTool("Measure");
        lineStart.current = { x, y, point };
        return;
      }
      if (erasing) {
        if (event.type === "pointerdown" && event.isPrimary && event.button === 0) {
          const { width, height } = chart.paneSize();
          if (x < 0 || y < 0 || x >= width || y >= height) return;
          event.preventDefault();
          event.stopPropagation();
          if (locked || hidden) return;
          const hit = renderDrawingsRef.current?.drawingAt(x, y);
          if (hit && !hit.locked) {
            setDrawings(current => current.filter(d => d.id !== hit.id || d.locked));
            setSelectedId(null);
          }
        }
        return;
      }
      if (gestures.handlePointer(event, chart, x, y)) return;
    }
    if (!drag && handleTradeLinePointer(event, x, y)) return;

    if (drag) {
      if (event.pointerId !== drag.pointerId) return;
      const { original, index } = drag;
      const dx = x - drag.x;
      const dy = y - drag.y;
      let next = original;
      if (event.type !== "pointercancel" && Math.hypot(dx, dy) > 2) {
        if (original.marker && index >= 0) {
          const center = projectDrawingPoint(chart, series, original.points[0]);
          if (center) {
            const resized = resizeMarker(original, center, index, dx, dy);
            const point = getPoint(resized.x, resized.y, false);
            if (point) next = { ...original, points: [point], style: { ...original.style, markerSize: resized.size } };
          }
        } else if (drag.tableOrigin) {
          // At a pane edge the visible table can be offset from its stored anchor.
          const { width, height } = chart.paneSize();
          const left = Math.max(0, Math.min(width - 1, drag.tableOrigin.x + dx));
          const top = Math.max(0, Math.min(height - 1, drag.tableOrigin.y + dy));
          const point = getPoint(left, top, false);
          if (original.screenAnchor) next = { ...original, screenAnchor: { x: left / width, y: top / height } };
          else if (point) next = { ...original, points: [point] };
        } else if (original.screenAnchor && (original.tool !== "Note" || index === 1)) {
          const { width, height } = chart.paneSize();
          next = { ...original, screenAnchor: {
            x: Math.max(0, Math.min(1, original.screenAnchor.x + dx / width)),
            y: Math.max(0, Math.min(1, original.screenAnchor.y + dy / height)),
          } };
        } else if (original.tool === "Note" && index === 1) {
          // Keep the grab offset when moving a note by its text.
          const label = projectDrawingPoint(chart, series, original.points[1]);
          const point = label && getPoint(label.x + dx, label.y + dy, snapMode(event));
          if (point) next = moveDrawingAnchor(original, index, point);
        } else if (index < 0 || original.tool === "Text" || original.tool === "Table") {
          const points = original.points.map(point => {
            const anchor = projectDrawingPoint(chart, series, point);
            return anchor && getPoint(anchor.x + dx, anchor.y + dy, false);
          });
          if (points.every(p => p !== null)) next = { ...original, points };
        } else {
          let point = getPoint(x, y, snapMode(event));
          if (original.tool === "Gann Square Fixed" || (original.tool === "Gann Square" && event.shiftKey)) {
            const fixed = projectDrawingPoint(chart, series, original.points[1 - index]);
            const moving = projectDrawingPoint(chart, series, original.points[index]);
            if (fixed && moving) {
              const aspect = original.tool === "Gann Square Fixed" || moving.x === fixed.x
                ? 1 : Math.abs((moving.y - fixed.y) / (moving.x - fixed.x));
              const corner = squareCorner(fixed, { x, y }, aspect);
              point = getPoint(corner.x, corner.y, false);
            }
          }
          if (original.position && (index === 0 || index === 3)) {
            const fixed = projectDrawingPoint(chart, series, original.points[index === 0 ? 1 : 0]);
            if (fixed) point = getPoint(index === 0 ? Math.min(x, fixed.x - 24) : Math.max(x, fixed.x + 24), y, false);
          }
          if (point) next = moveDrawingAnchor(original, index, point);
        }
      }
      if (original.tool !== "Regression Trend" || next.points[0].time !== next.points[1].time) {
        setDrawings(current => current.map(d => d.id === original.id ? next : d));
      } else {
        // A collapsed regression range keeps the last valid preview.
        next = drawings.find(d => d.id === original.id) ?? original;
      }

      if (event.type !== "pointermove") {
        if (event.type === "pointerup") recordMove(original, next);
        if (event.type === "pointerup" && isInlineAnnotation(original.tool) && Math.hypot(dx, dy) <= 2) {
          if (original.tool === "Table" && original.cells) {
            const box = renderDrawingsRef.current?.annotationBounds(original.id);
            setInitialCell(tableCellAt(original.cells, box, x, y));
          }
          setInlineDraft(original);
        }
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

      const editable = isEditorTool(drawing.tool) || !!drawing.marker;
      let index: number | null | undefined;
      if (drawing.marker) {
        const center = projectDrawingPoint(chart, series, drawing.points[0]);
        index = center && hitMarker(drawing, center, x, y, selectedId === drawing.id);
      } else if (editable) {
        index = renderDrawingsRef.current?.hitTest(drawing.id, x, y);
      } else {
        index = drawing.points.findIndex(point => {
          const anchor = projectDrawingPoint(chart, series, point);
          return anchor && Math.hypot(x - anchor.x, y - anchor.y) <= 8;
        });
      }
      if (index == null || (index < 0 && !editable)) continue;

      element.style.cursor = drawing.locked ? "pointer" : index < 0 ? "move"
        : drawing.marker ? index % 2 === 0 ? "nwse-resize" : "nesw-resize"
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
        const tableOrigin = drawing.tool === "Table" ? renderDrawingsRef.current?.annotationBounds(drawing.id) : undefined;
        anchorDragRef.current = { index, original: drawing, x, y, pointerId: event.pointerId, tableOrigin };
        element.setPointerCapture(event.pointerId);
      }
      return;
    }

    if (event.type === "pointerdown") setSelectedId(null);
    if (activeAnchor) setActiveAnchor(null);
  };

  const handleDrawingDrag = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button === 2) return;
    if (tool !== "Measure" && !isEditorTool(tool)) return;
    // Selecting a tool only arms it. Wait for a chart anchor before previewing.
    if (!event.isPrimary) return;
    if (event.type === "pointermove" && !isFreehand(tool) && !lineStart.current && !draft.length) return;
    const chart = chartRef.current;
    if (!chart) return;

    const element = event.currentTarget;
    const bounds = element.getBoundingClientRect();
    const x = event.clientX - bounds.left - chart.priceScale("left").width();
    const y = event.clientY - bounds.top;
    const { width, height } = chart.paneSize();
    let point = x >= 0 && x < width && y >= 0 && y < height
      ? getPoint(x, y, !isFreehand(tool) && snapMode(event), tool === "Measure")
      : null;

    // The chart's click subscription drops the second of two fast clicks.
    // Capture line anchors directly so rapid taps and dragging both work.
    if (!isFreehand(tool)) {
      const count = DRAWING_POINTS[tool];
      const start = lineStart.current;
      if (event.type === "pointerdown") {
        if (!point || event.button !== 0) return;
        event.preventDefault();
        element.setPointerCapture(event.pointerId);
        element.focus({ preventScroll: true });
        if (tool === "Measure") setMeasurement(null);
        if (tool === "Ghost Feed" && !draft.length) {
          const format = seriesRef.current?.options().priceFormat;
          const tick = symbol.startsWith("XAU/") ? 0.001 : format?.type === "price" ? format.minMove : 0.00001;
          setGhost(ghostInputs(renderDrawingsRef.current?.candles.recent() ?? [], tick, nextDrawingId.current));
        }
        lineStart.current = { x, y, point };
        return;
      }
      // Place each ABCD vertex separately so a small drag on A cannot also commit B.
      const dragged = start && !draft.length && count > 1 && tool !== "ABCD Pattern"
        && Math.hypot(x - start.x, y - start.y) > 5;
      const first = draft[0] ?? (dragged ? start.point : undefined);
      if (point && first && tool === "Time Cycles") point = { ...point, price: first.price };
      if (point && first && seriesRef.current && (tool === "Gann Square Fixed" || ((tool === "Gann Square" || tool === "Rectangle") && event.shiftKey))) {
        const fixed = projectDrawingPoint(chart, seriesRef.current, first);
        if (fixed) {
          const corner = squareCorner(fixed, { x, y });
          point = getPoint(corner.x, corner.y, false);
        }
      }
      if (event.type === "pointermove") {
        if (dragged) setDraft([start.point]);
        if (dragged || draft.length) setPreviewPoint(point);
        return;
      }
      lineStart.current = null;
      setPreviewPoint(null);
      if (tool === "Measure" && (!point || event.type === "pointercancel")) {
        setDraft([]);
        setTool("Cross");
        return;
      }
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
      if (tool === "ABCD Pattern" && !draft.length) point = start.point;
      const points = dragged ? [start.point, point] : [...draft, point];
      if (isOpenEnded(tool)) {
        if (tool === "Polyline" && draft.length >= 3 && seriesRef.current) {
          const origin = projectDrawingPoint(chart, seriesRef.current, draft[0]);
          if (origin && Math.hypot(x - origin.x, y - origin.y) <= 8) {
            addDrawing(tool, draft, { closed: true });
            return;
          }
        }
        const last = draft.at(-1);
        const series = seriesRef.current;
        const anchor = last && series && projectDrawingPoint(chart, series, last);
        // A second click on the endpoint finishes without duplicating it.
        if (anchor && Math.hypot(x - anchor.x, y - anchor.y) <= 5) {
          if (draft.length >= count) addDrawing(tool, draft);
        } else {
          setDraft(points);
        }
        return;
      }
      if (isCycleTool(tool) && points.length === 2 && seriesRef.current) {
        const origin = projectDrawingPoint(chart, seriesRef.current, points[0]);
        const end = projectDrawingPoint(chart, seriesRef.current, points[1]);
        if (origin && end && Math.abs(origin.x - end.x) < 2) {
          setDraft([points[0]]);
          return;
        }
      }
      if ((tool === "Regression Trend" || tool === "Bars Pattern") && points[0].time === points[1]?.time) {
        setDraft([points[0]]);
        return;
      }
      if (points.length === count && isInlineAnnotation(tool)) {
        setDraft([]);
        const id = nextDrawingId.current++;
        setSelectedId(id);
        if (tool === "Table") {
          setInitialCell(-1);
          setInlineDraft({ id, tool, points, cells: resizeTable([], 3, 3) });
        } else setInlineDraft({ id, tool, points, text: "" });
        setHidden(false);
        if (!keepDrawing) setTool("Cross");
        return;
      }
      if (points.length === count && isAnnotationTool(tool)
        && !["Price note", "Price label", "Pin", "Flag mark", "Signpost"].includes(tool)) {
        setDraft([]);
        setAnnotation({ id: -1, tool, points });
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
        brushRef.current = [...brushRef.current, point];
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
      positive: styles.getPropertyValue("--terminal-positive").trim(),
      negative: styles.getPropertyValue("--terminal-negative").trim(),
      grid: styles.getPropertyValue("--terminal-border").trim(),
    };

    // Match the gold drawing labels without changing trade protection rounding.
    const goldPrice = new Intl.NumberFormat("en-US", { minimumFractionDigits: 3, maximumFractionDigits: 3 });
    const chart = createChart(container, {
      width: container.clientWidth,
      height: container.clientHeight,

      layout: {
        background: {
          color: colors.background,
        },
        textColor: colors.text,
        fontFamily: styles.fontFamily,
      },

      grid: {
        vertLines: {
          color: colors.grid,
        },
        horzLines: {
          color: colors.grid,
        },
      },

      leftPriceScale: { borderColor: colors.grid },
      rightPriceScale: {
        borderColor: colors.grid,
      },

      timeScale: {
        borderColor: colors.grid,
        timeVisible: true,
        lockVisibleTimeRangeOnResize: true,
        rightOffset: 5,
      },
    });

    chartRef.current = chart;
    const precision = chartPrecision(symbol);

    const series = chart.addSeries(CandlestickSeries, {
      ...CANDLE_COLORS,
      // A chart-wide gold formatter would also override the volume pane's K/M/B labels.
      priceFormat: symbol.startsWith("XAU/") ? {
        type: "custom", formatter: goldPrice.format, minMove: 10 ** -precision,
      } : {
        type: "price",
        precision,
        minMove: 10 ** -precision,
      },
    });
    seriesRef.current = series;
    renderDrawingsRef.current = createDrawingLayer(chart, series, intervalSeconds, colors.background, protectionFormat(symbol),
      ({ x, y, w, h }, left) => {
        const atTop = y < 55;
        chartContainerRef.current?.toggleAttribute("data-label-at-top", atTop);
        const input = textInput.current ?? tableInput.current;
        if (!input) return;
        input.style.opacity = "1";
        input.style.transform = "translate(" + Math.round(x + left) + "px, " + Math.round(y) + "px)";
        input.style.width = Math.ceil(w + (tableInput.current ? 0 : 1)) + "px";
        if (tableInput.current) {
          input.dataset.x = String(x);
          input.dataset.y = String(y);
        }
        input.style.height = h + "px";
      });
    tradeLinesRef.current = createTradeLineLayer(series, chart, intervalSeconds, () => {
      syncDraft.current?.();
      syncAlerts.current?.();
    }, theme, colors, !isViewMode());
    updateChartSeries.current = createChartSeries(chart, series);

    let pointerId: number | undefined;
    let trackRangeUntil = 0;
    const startTracking = (event: globalThis.PointerEvent) => {
      stopScrollFromChart();
      if (event.button === 0) pointerId = event.pointerId;
    };
    const finishTracking = (event: globalThis.PointerEvent) => {
      if (pointerId !== event.pointerId) return;
      pointerId = undefined;
      trackRangeUntil = performance.now() + 500;
      queueViewportFromChart(true);
    };
    const captureBeforeHide = () => {
      if (document.visibilityState === "hidden") {
        stopScrollFromChart();
        publishPendingViewport();
      }
    };

    container.addEventListener("pointerdown", startTracking, true);
    window.addEventListener("pointerup", finishTracking);
    window.addEventListener("pointercancel", finishTracking);
    document.addEventListener("visibilitychange", captureBeforeHide, true);
    chart.timeScale().subscribeVisibleLogicalRangeChange((range) => {
      updateLatestButton();
      if (latestScrollFrame.current) return;
      trackRange(range);
      checkHistory(range);
      if (!updatingDataRef.current && (pointerId !== undefined || performance.now() < trackRangeUntil)) {
        queueViewportFromChart(true);
      }
    });
    chart.subscribeClick(({ point, paneIndex, sourceEvent }) => {
      if (point && paneIndex === 0) handleChartClick(point.x, point.y, sourceEvent);
    });

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const scroll = createTimeScroll(chart);
    timeScroll.current = scroll;
    const windowsChrome = /Windows/.test(navigator.userAgent) && /Chrome\//.test(navigator.userAgent);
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
      const priceScale = series.priceScale();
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
      if (step) {
        priceScale.setVisibleRange({ from: center - halfSpan, to: center + halfSpan });
        queueViewportFromChart(true);
      }
      if (pendingPixels) zoomFrame = requestAnimationFrame(animatePriceZoom);
    };

    const handleWheel = (event: WheelEvent) => {
      if (latestScrollFrame.current) stopScrollFromChart();
      trackRangeUntil = performance.now() + 500;
      if (event.ctrlKey || event.metaKey || event.defaultPrevented) return scroll.stop();

      const bounds = container.getBoundingClientRect();
      const x = event.clientX - bounds.left - chart.priceScale("left").width();
      const y = event.clientY - bounds.top;
      const { width, height } = chart.paneSize();
      const dragging = event.buttons || tradeDragRef.current || anchorDragRef.current;
      if (x >= 0 && x < width && y >= 0 && y < height) {
        if (dragging || reducedMotion.matches || !event.cancelable) return scroll.stop();
        event.preventDefault();
        event.stopPropagation();
        stopPriceZoom();
        const unit = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 32
          : event.deltaMode === WheelEvent.DOM_DELTA_PAGE ? 120 : windowsChrome ? 1 / window.devicePixelRatio : 1;
        scroll.scroll(x, event.deltaX * unit, event.deltaY * unit);
        return;
      }

      scroll.stop();
      if (!event.deltaY || Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
      const priceScale = series.priceScale();
      const { handleScale, leftPriceScale } = chart.options();
      const distance = leftPriceScale.visible ? event.clientX - bounds.left : bounds.right - event.clientX;
      if (distance > priceScale.width() || y >= height) return;

      // Intercept only the price axis before the chart turns the wheel into time zoom.
      event.preventDefault();
      event.stopPropagation();
      // The library accepts raw ranges only on a regular price scale.
      const dragAxes = typeof handleScale === "boolean" ? handleScale : handleScale.axisPressedMouseMove;
      if (dragging || priceScale.options().mode !== 0 || !(typeof dragAxes === "boolean" ? dragAxes : dragAxes.price)) return;

      const unit = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 32
        : event.deltaMode === WheelEvent.DOM_DELTA_PAGE ? container.clientHeight : 1;
      const pixels = Math.max(-150, Math.min(150, event.deltaY * unit));
      // Reverse immediately, even if several wheel events are still easing out.
      if (pixels * pendingPixels < 0 && Math.abs(pendingPixels) > Math.abs(pixels)) pendingPixels = 0;
      pendingPixels += pixels;
      if (zoomFrame === undefined) {
        lastFrame = performance.now();
        zoomFrame = requestAnimationFrame(animatePriceZoom);
      }
    };
    container.addEventListener("wheel", handleWheel, { capture: true, passive: false });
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
      cancelAnimationFrame(plusFrame.current);
      plusFrame.current = 0;
      scroll.stop();
      timeScroll.current = null;
      stopPriceZoom();
      cancelAnimationFrame(latestScrollFrame.current);
      latestScrollFrame.current = 0;
      cancelAnimationFrame(viewportFrame.current);
      publishPendingViewport();
      container.removeEventListener("pointerdown", startTracking, true);
      window.removeEventListener("pointerup", finishTracking);
      window.removeEventListener("pointercancel", finishTracking);
      document.removeEventListener("visibilitychange", captureBeforeHide, true);
      container.removeEventListener("pointerdown", stopPriceZoom, true);
      container.removeEventListener("wheel", handleWheel, true);
      chart.remove();
      chartRef.current = null;
      pricePlots.current = [];
      seriesRef.current = null;
      renderDrawingsRef.current = null;
      tradeLinesRef.current = null;
      badgePressRef.current = null;
      const drag = tradeDragRef.current;
      tradeDragRef.current = null;
      if (drag && container.hasPointerCapture(drag.pointerId)) container.releasePointerCapture(drag.pointerId);
      container.style.cursor = "";
      updateChartSeries.current = null;
      firstTimeRef.current = undefined;
    };
  }, [symbol, theme, intervalSeconds, trackRange]);

  useEffect(() => {
    chartRef.current?.applyOptions({
      grid: {
        vertLines: { visible: chartDisplay.grid },
        horzLines: { visible: chartDisplay.grid },
      },
    });
  }, [symbol, theme, intervalSeconds, chartDisplay.grid]);

  const scaleControl = usePriceScale(chartRef, seriesRef, chartContainerRef, theme, scaleOptions, scaleRatio,
    onScaleOptions, onScaleRatio, () => queueViewport(true));
  const display = scaleControl.options;
  const marketCandles = useMemo(() => toChartCandles(candles), [candles]);

  const priceChart = priceChartType(settings.type);
  const precision = chartPrecision(symbol);
  // Freeze each style's threshold while live ticks and older history arrive.
  const [threshold, setThreshold] = useState<{ style: PriceChart; size: number }>();
  const box = threshold && threshold.style === priceChart ? threshold.size
    : priceChart === "renko" || priceChart === "pointFigure" ? atrBoxSize(marketCandles, precision)
    : priceChart === "kagi" ? reversalAtr(marketCandles) : undefined;
  if (threshold?.style !== priceChart || threshold?.size !== box) {
    if (box) setThreshold({ style: priceChart, size: box });
    else if (threshold) setThreshold(undefined);
  }
  const chartCandles = useMemo(() => {
    if (!priceChart) return marketCandles;
    if (priceChart === "lineBreak") return lineBreak(marketCandles);
    if (!box) return [];
    if (priceChart === "pointFigure") return pointFigure(marketCandles, box, precision);
    return priceChart === "kagi" ? kagi(marketCandles, box) : renkoBricks(marketCandles, box, precision);
  }, [priceChart, marketCandles, box, precision]);

  const updateLatestButton = useEffectEvent(() => {
    const timeScale = chartRef.current?.timeScale();
    const latest = chartCandles.at(-1)?.time;
    const range = timeScale?.getVisibleLogicalRange();
    const index = latest === undefined ? null : timeScale?.timeToIndex(latest);
    setHasNewerBars(!!range && index != null && index > range.to);
  });

  const showVolume = settings.indicators.includes("volume24h") && !settings.hiddenIndicators?.includes("volume24h");
  const volume24h = useVolume24h(showVolume, symbol, intervalSeconds, candles, chartCandles);

  const headerTimeframe = priceChart === "lineBreak" ? `${timeframe} · Line Break [${LINE_BREAK_COUNT}]`
    : priceChart === "pointFigure" ? `${timeframe} · PnF [ATR(${ATR_PERIOD})${box ? ", " + box.toFixed(precision) : ""}, ${PNF_REVERSAL}]`
    : priceChart === "renko" ? `${timeframe} · Renko [ATR(${ATR_PERIOD})${box ? ", " + box.toFixed(precision) : ""}]`
    : priceChart === "kagi" ? `${timeframe} · Kagi [ATR(${ATR_PERIOD})${box ? ", " + Number(box.toFixed(8)) : ""}]`
    : timeframe;

  const { daily, count: indicatorHistory } = historyNeeded(settings, intervalSeconds);
  const [hourly, setHourly] = useState<ChartCandle[]>([]);
  // Use one hourly history request for daily studies instead of paging through weeks of minute bars.
  useEffect(() => {
    if (!daily) return;
    const controller = new AbortController();
    fetchMarketHistory(symbol, "1h", undefined, controller.signal, 1000).then(bars => {
      if (!controller.signal.aborted) setHourly(bars.map(({ date, ...bar }) => ({
        ...bar, time: Math.floor(Date.parse(date) / 1000) as UTCTimestamp,
      })));
    }).catch(() => {
      // Daily levels can still be calculated from the chart's own history.
      if (!controller.signal.aborted) setHourly([]);
    });
    return () => controller.abort();
  }, [daily, symbol]);

  // A price-based timeline needs more source bars than a regular chart.
  const fillPriceHistory = useEffectEvent(() => {
    if (marketCandles.length < indicatorHistory) {
      onLoadOlder();
      return;
    }
    if (!priceChart) return;
    const target = { lineBreak: 200, kagi: 110, renko: 150, pointFigure: 80 }[priceChart];
    if (chartCandles.length < target && marketCandles.length < 1000) onLoadOlder();
  });
  const firstMarketTime = marketCandles[0]?.time;
  useEffect(() => {
    if (firstMarketTime !== undefined) fillPriceHistory();
  }, [priceChart, firstMarketTime, indicatorHistory]);

  // A synthetic brick must never trigger a position exit.
  const resolved = useMemo(() => updatePositionExits(drawings, marketCandles, intervalSeconds),
    [drawings, marketCandles, intervalSeconds]);
  useEffect(() => {
    if (resolved !== drawings) setDrawings(current => current === drawings ? resolved : current);
  }, [resolved, drawings, setDrawings]);

  const previousType = useRef(settings.type);
  useEffect(() => {
    const chart = chartRef.current;
    const series = seriesRef.current;
    if (!chart || !series) return;

    const scale = chart.timeScale();
    const range = scale.getVisibleLogicalRange();
    const changedTimeline = previousPriceChart.current !== priceChart;
    const previousFirstTime = changedTimeline ? undefined : firstTimeRef.current;
    const firstTime = chartCandles[0]?.time;
    updatingDataRef.current = true;
    try {
      setPriceTimeline(chart, marketCandles, chartCandles);
      renderDrawingsRef.current?.candles.set(chartCandles);
      const plots = updateChartSeries.current?.(chartCandles, plotSettings, indicatorsHidden ? [] : applied, display, symbol, hourly, volume24h);
      volumePane.current = plots?.volumePane;
      pricePlots.current = plots?.pricePlots ?? [];

      if (firstTime !== undefined && previousFirstTime === undefined) {
        const normal = initialRange(chartCandles.length, scale.width(), priceChart);
        setNormalRange(normal);
        if (lastViewport.current && previousType.current === settings.type && firstTimeRef.current === undefined) {
          restoreChartViewport(chart, series, lastViewport.current);
        } else {
          scale.setVisibleLogicalRange(normal);
        }
      } else if (range && firstTime !== undefined && previousFirstTime !== undefined && firstTime < previousFirstTime) {
        const prepended = chartCandles.findIndex(({ time }) => time === previousFirstTime);
        if (prepended > 0) {
          scale.setVisibleLogicalRange({ from: range.from + prepended, to: range.to + prepended });
        }
      }

      firstTimeRef.current = firstTime;
      previousPriceChart.current = priceChart;
      updateLatestButton();
      if (firstTime !== undefined && (previousFirstTime === undefined || previousType.current !== settings.type)) {
        queueViewportFromChart(false);
        previousType.current = settings.type;
      }
    } finally {
      updatingDataRef.current = false;
    }
  }, [symbol, theme, chartCandles, marketCandles, settings, plotSettings, indicatorsHidden, applied, display, priceChart, hourly, volume24h, setNormalRange]);

  // Pane elements are created on the chart's next paint. Track separator drags
  // and changes in the height of any pane above the volume histogram.
  useEffect(() => {
    const chart = chartRef.current;
    const legend = volumeLegend.current;
    const container = chartContainerRef.current;
    if (!chart || !legend || !container || !volumePane.current) return;
    const position = () => {
      const pane = volumePane.current?.getHTMLElement();
      if (!pane) return;
      legend.style.top = (pane.getBoundingClientRect().top - container.getBoundingClientRect().top + 4) + "px";
    };
    const observer = new ResizeObserver(position);
    const frame = requestAnimationFrame(() => {
      for (const pane of chart.panes()) {
        const element = pane.getHTMLElement();
        if (element) observer.observe(element);
      }
      position();
    });
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
    };
  }, [symbol, theme, intervalSeconds, plotSettings, applied]);

  useEffect(() => {
    const chart = chartRef.current;
    const series = seriesRef.current;
    if (priceChart || !chartDisplay.countdown || !chart || !series || !countdownRef.current) return;
    const detach = attachCandleCountdown(chart, series, settings.type, intervalSeconds, countdownRef.current);
    return () => {
      // Chart removal already detaches all its primitives.
      detach(seriesRef.current !== series);
    };
  }, [chartDisplay.countdown, settings.type, symbol, theme, intervalSeconds, priceChart]);

  useEffect(() => {
    const scale = chartRef.current?.timeScale();
    if (!scale || !navigation) return;
    stopScrollFromChart();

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
      queueViewportFromChart(true);
    } finally {
      updatingDataRef.current = false;
    }
  }, [navigation]);

  const reserveDraft = !!order && pendingOrders.length > 0;
  useEffect(() => {
    const displayed = editing && proposed
      ? new Map(positions).set(editing.id, { ...editing, ...proposed })
      : positions;
    const pending = editingPending && pendingPreview
      ? pendingOrders.map(item => item.id === editingPending.id ? pendingPreview : item)
      : pendingOrders;
    tradeLinesRef.current?.setPositions(symbol, displayed, pending, marksHidden,
      { alignment, levels, positions: showPositions, reserveDraft }, display.priceOnly);
  }, [positions, pendingOrders, symbol, theme, intervalSeconds, marksHidden, editing, proposed, alignment, levels, showPositions,
    editingPending, pendingPreview, reserveDraft, display.priceOnly]);

  const askSource = priceSource === "ask";
  const showMarketBid = !!priceChart && !askSource;
  const showAverage = plotSettings.indicators.includes("visibleAverage") && !settings.hiddenIndicators?.includes("visibleAverage");
  useScaleLines(chartRef, seriesRef, showAverage
    ? { ...display, averageLine: true, averageLabel: display.indicatorLabels || display.averageLabel }
    : display, chartCandles,
    showMarketBid ? quotes[symbol]?.bid?.price ?? marketCandles.at(-1)?.close
      : display.bidAskLabels || display.bidLine ? quotes[symbol]?.bid?.price : undefined,
    display.bidAskLabels || display.askLine || askSource ? quotes[symbol]?.ask?.price : undefined,
    askSource, theme, showMarketBid, marketCandles);

  useEffect(() => {
    // Format labels only. Candles, drawings and trades retain their original UTC timestamps.
    const local = (time: Time) => chartDate(Number(time) * 1000, offset);
    const month = new Intl.DateTimeFormat("en", { month: "short", timeZone: "UTC" });
    const weekday = new Intl.DateTimeFormat("en", { weekday: "short", timeZone: "UTC" });
    function clock(date: string, seconds: boolean) {
      const hour = Number(date.slice(11, 13));
      const minutes = date.slice(13, seconds ? 19 : 16);
      return display.twelveHour ? (hour % 12 || 12) + minutes + (hour >= 12 ? " PM" : " AM") : date.slice(11, 13) + minutes;
    }
    const day = (date: string) => display.weekdays ? weekday.format(new Date(date)) + " " : "";
    chartRef.current?.applyOptions({
      localization: { timeFormatter: (time: Time) => {
        const date = local(time);
        return day(date) + date.slice(0, 10) + " " + clock(date, display.seconds);
      } },
      timeScale: {
        tickMarkFormatter(time: Time, type: TickMarkType) {
          if (typeof time !== "number" || (!offset && !display.weekdays && !display.twelveHour && !display.seconds)) return null;
          const date = local(time);
          if (type === TickMarkType.Year) return date.slice(0, 4);
          if (type === TickMarkType.Month) return month.format(new Date(date));
          if (type === TickMarkType.DayOfMonth) return day(date) + date.slice(8, 10);
          return clock(date, display.seconds);
        },
      },
    });
  }, [symbol, theme, intervalSeconds, offset, display.weekdays, display.twelveHour, display.seconds]);

  useEffect(() => {
    tradeLinesRef.current?.setPricing(quotes, account.currency);
  }, [quotes, account.currency, theme]);

  useEffect(() => {
    const allowPan = !zoom.active && tool !== "Measure" && !isEditorTool(tool);
    const strongSnap = invertMagnet ? !magnet : magnet && magnetStrength === "Strong";
    chartRef.current?.applyOptions({
      crosshair: {
        mode: cursorMode !== "Cross" && cursorMode !== "Dot" ? CrosshairMode.Hidden
          : strongSnap && !zoom.active ? CrosshairMode.MagnetOHLC : CrosshairMode.Normal,
        vertLine: { visible: !cursorTime, labelVisible: !cursorTime },
      },
      handleScroll: {
        pressedMouseMove: allowPan,
        horzTouchDrag: allowPan,
        vertTouchDrag: allowPan,
      },
    });
  }, [theme, magnet, magnetStrength, invertMagnet, tool, cursorTime, cursorMode, zoom.active]);

  const patternText = theme === "dark" ? "#92baff" : "#1f4bd1";
  useEffect(() => {
    const visible: ChartDrawing[] = hidden ? [] : drawings.filter(d => d.id !== inlineDraft?.id).map(drawing => ({
      ...drawing,
      selected: !locked && selectedId === drawing.id,
      activeAnchor: !locked && !drawing.locked && activeAnchor?.id === drawing.id ? activeAnchor.index : undefined,
    }));
    if (inlineDraft) visible.push({ ...inlineDraft, selected: true, editingText: true });
    const points = previewPoint ? [...draft, previewPoint] : draft;
    const preview = tool !== "Cross" && draft.length
      ? [{ id: -1, tool, points, ghost: tool === "Ghost Feed" ? ghost : undefined, style: isProjectionTool(tool) ? projectionStyle : undefined }] : [];
    const cursor: ChartDrawing[] = cursorTime ? [{
      id: -2, tool: "Vertical Line", points: [cursorTime], locked: true,
      style: { width: 1, color: theme === "dark" ? "#9da5a9" : "#68778b", dash: "dashed" },
    }] : [];
    const layers: ChartDrawing[] = [...visible, ...preview, ...cursor, ...(measurement ? [measurement] : [])];
    renderDrawingsRef.current?.render(layers.map(drawing =>
      isInlineAnnotation(drawing.tool)
        ? { ...drawing, style: { ...drawing.style, ...chartTextStyle(drawing, theme === "dark"),
            ...(drawing.tool === "Table" ? tableStyle(drawing, theme === "dark") : {}) } }
        : ((isPatternTool(drawing.tool) && !usesPatternBadges(drawing.tool)) || isAnnotationTool(drawing.tool))
        && !drawing.style?.textColor && !drawing.style?.color
        ? { ...drawing, style: { ...drawing.style, textColor: patternText } } : drawing));
  }, [theme, patternText, inlineDraft, cursorTime, hidden, locked, selectedId, activeAnchor, drawings, tool, draft, ghost, previewPoint, measurement, projectionStyle]);

  const selected = inlineDraft ?? (!locked && !hidden && drawings.find(d => d.id === selectedId));
  const textInk = inlineDraft && chartTextStyle(inlineDraft, theme === "dark");
  const editorDrawing = selected || ((projectionOpen || isProjectionTool(tool)) && {
    id: -1, tool: "Long Position" as const, points: [], style: projectionStyle,
  });
  function removeSelected() {
    if (!selected || selected.locked) return;
    setInlineDraft(null);
    setDrawings(current => current.filter(d => d.id !== selectedId));
    setSelectedId(null);
    setActiveAnchor(null);
  }

  const draftEntry = order?.reference ?? candles.at(-1)?.close;

  function resetView() {
    zoom.reset();
    stopChartScroll();
    const chart = chartRef.current;
    const count = seriesRef.current?.data().length;
    if (!chart || !count) return;
    scaleControl.fit();
    const scale = chart.timeScale();
    scale.setVisibleLogicalRange(initialRange(count, scale.width(), priceChart));
  }

  function scrollToLatest() {
    timeScroll.current?.stop();
    const timeScale = chartRef.current?.timeScale();
    const range = timeScale?.getVisibleLogicalRange();
    if (!timeScale || !range || latestScrollFrame.current) return;

    const start = timeScale.scrollPosition();
    const target = timeScale.options().rightOffset;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      scaleControl.fit();
      timeScale.scrollToPosition(target, false);
      queueViewport(true);
      return;
    }

    const span = Math.max(1, range.to - range.from);
    const duration = Math.min(850, 350 + 120 * Math.log2(1 + Math.abs(target - start) / span));
    const startedAt = performance.now();

    const animate = (now: number) => {
      const progress = Math.min(1, (now - startedAt) / duration);
      const eased = progress * progress * (3 - 2 * progress);
      timeScale.scrollToPosition(start + (target - start) * eased, false);
      latestScrollFrame.current = progress < 1 ? requestAnimationFrame(animate) : 0;
      if (progress === 1) queueViewport(true);
    };

    cancelAnimationFrame(viewportFrame.current);
    viewportFrame.current = 0;
    latestScrollFrame.current = requestAnimationFrame(animate);
    scaleControl.fit();
  }

  function formatPrice(value: number) {
    const format = seriesRef.current?.options().priceFormat;
    const digits = symbol.startsWith("XAU/") ? 3 : format?.type === "price" ? format.precision : 5;
    return value.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
  }

  const gestures = useCursorGestures(cursorMode, showValues, chartCandles, symbol, formatPrice);

  function targetAt(x: number, y: number): ChartTarget | null {
    const pane = chartRef.current?.paneSize();
    if (!pane || x < 0 || y < 0 || x >= pane.width || y >= pane.height) return null;
    const point = getPoint(x, y, false);
    return point && { x, y, point, price: formatPrice(point.price) };
  }

  function pasteOnChart(text: string, target: ChartTarget) {
    if (!text.trim()) return;
    selectTool("Cross");
    setHidden(false);
    if (copied.current?.text === text) duplicateDrawing(copied.current.drawing, target);
    else addDrawing("Text", [target.point], { text: text.trim().slice(0, 240) });
  }

  function toggleLabelAnchor() {
    const chart = chartRef.current;
    const series = seriesRef.current;
    if (!chart || !series || !selected || !isInlineAnnotation(selected.tool)) return;
    const { width, height } = chart.paneSize();
    const fixed = selected.screenAnchor;
    const labelIndex = selected.points.length - 1;
    const pixel = fixed ? { x: fixed.x * width, y: fixed.y * height } : projectDrawingPoint(chart, series, selected.points[labelIndex]);
    if (!pixel || !width || !height) return;
    const point = fixed ? getPoint(pixel.x, pixel.y, false) : selected.points[labelIndex];
    if (!point) return;
    const screenAnchor = fixed ? undefined : {
      x: Math.max(0, Math.min(1, pixel.x / width)), y: Math.max(0, Math.min(1, pixel.y / height)),
    };
    const next = { ...moveDrawingAnchor(selected, labelIndex, point), screenAnchor };
    if (inlineDraft) {
      setInlineDraft(next);
      focusInlineEditor();
    } else setDrawings(current => current.map(d => d.id === next.id ? next : d));
  }

  function duplicateDrawing(original: ChartDrawing, target?: ChartTarget) {
    const chart = chartRef.current;
    const series = seriesRef.current;
    if (!chart || !series) return;
    if (original.screenAnchor) {
      const { width, height } = chart.paneSize();
      const screenAnchor = {
        x: target ? target.x / width : Math.min(1, original.screenAnchor.x + 24 / width),
        y: target ? target.y / height : Math.max(0, original.screenAnchor.y - 24 / height),
      };
      const id = nextDrawingId.current++;
      setDrawings(current => [...current, { ...original, id, screenAnchor, locked: false }]);
      setSelectedId(id);
      return;
    }
    const first = projectDrawingPoint(chart, series, original.points[0]);
    if (!first) return;
    const dx = target ? target.x - first.x : 24;
    const dy = target ? target.y - first.y : -24;
    const points = original.points.map(point => {
      const p = projectDrawingPoint(chart, series, point);
      return p && getPoint(p.x + dx, p.y + dy, false);
    });
    if (!points.every(p => p !== null)) return;
    const copy = { ...original, id: nextDrawingId.current++, points, locked: false };
    setDrawings(current => [...current, copy]);
    setSelectedId(copy.id);
  }

  return (
    <>
      {annotation && (
        <AnnotationDialog dark={theme === "dark"} drawing={annotation} onClose={() => {
          if (annotation.id < 0 && !keepDrawing) selectTool("Cross");
          setAnnotation(null);
        }} onSave={next => {
          if (inlineDraft) finishInlineEdit(next);
          else if (next.id < 0) {
            const id = nextDrawingId.current++;
            setDrawings(current => [...current, { ...next, id }]);
            if (!keepDrawing) {
              setTool("Cross");
              setSelectedId(id);
            }
          } else {
            setDrawings(current => current.map(d => d.id === next.id ? next : d));
          }
          setAnnotation(null);
        }} />
      )}
      {pendingEdit && editingPending && accountId && (
        <ModifyPendingOrder
          key={`${accountId}:${editingPending.id}`}
          edit={pendingEdit} current={editingPending} symbol={symbol} quotes={quotes} account={account}
          onPreview={setPendingPreview} onSave={onChangePending} onDismiss={() => setPendingEdit(null)}
        />
      )}
      {edit && editing && accountId && (
        <ModifyPosition
          key={`${accountId}:${editing.id}`}
          edit={edit} trade={editing} symbol={symbol} quotes={quotes} account={account}
          positions={positions} accountId={accountId}
          onPreview={setProposed} onSave={onChangeProtection} onDismiss={() => setEdit(null)}
        />
      )}
      {chartDisplay.toolbar && <ChartToolbar
        canZoomOut={zoom.canZoomOut}
        selectedDrawing={selected ? selected.tool : undefined}
        magnet={{ strength: magnetStrength, snapIndicators: snapIndicators === "on", setSnapIndicators: enabled => {
          setSnapIndicators(enabled ? "on" : "off");
          if (enabled) setMagnet(true);
        }, select: strength => {
          setMagnetPreference(strength);
          setMagnet(true);
          chartContainerRef.current?.focus({ preventScroll: true });
        } }}
        cursor={{
          mode,
          showValues: values === "on",
          select: next => selectTool("Cross", next),
          toggleValues: () => setValues(values === "on" ? "off" : "on"),
        }}
        active={{
          [tool]: !zoom.active,
          "Zoom In": zoom.active === "Zoom In",
          "Zoom Out": zoom.active === "Zoom Out",
          "Magnet Mode": magnet,
          "Keep drawing": keepDrawing,
          "Lock all drawings": locked,
          "Lock indicators": indicatorsLocked,
          "Hide all drawings": hidden,
          "Show Object Tree": showObjects,
        }}
        objects={{ removableCount, indicatorCount, indicatorsHidden, setIndicatorsHidden, removeIndicators }}
        signedIn={Boolean(accountId)}
        onAction={selectTool}
        onMarker={next => {
          setMarker(next);
          selectTool("Icon");
        }}
        onProjectionOpen={setProjectionOpen}
      />}

      <div className="chart-plot" data-scale-left={display.left}
        onContextMenuCapture={event => {
          const rect = chartContainerRef.current?.getBoundingClientRect();
          const axis = seriesRef.current?.priceScale();
          if (!rect || !axis || !chartContainerRef.current?.contains(event.target as Node)) return;
          const distance = display.left ? event.clientX - rect.left : rect.right - event.clientX;
          if (distance > axis.width()) {
            if (tool === "Polyline" && draft.length >= DRAWING_POINTS.Polyline) {
              event.preventDefault();
              event.stopPropagation();
              addDrawing(tool, draft);
            }
            return;
          }
          event.preventDefault();
          event.stopPropagation();
          scaleTrigger.current?.click();
        }}
        onPointerMove={event => {
          const button = hasNewerBars && latestButtonRef.current?.getBoundingClientRect();
          if (button) {
            const dx = Math.max(button.left - event.clientX, event.clientX - button.right, 0);
            const dy = Math.max(button.top - event.clientY, event.clientY - button.bottom, 0);
            setNearLatestButton(Math.hypot(dx, dy) <= 100);
          }
          if (!display.plus || event.buttons || !chartContainerRef.current?.contains(event.target as Node)) return;
          const height = chartRef.current?.paneSize().height;
          if (!height) return;
          const y = Math.max(11, Math.min(height - 11, event.clientY - event.currentTarget.getBoundingClientRect().top));
          plusY.current = y;
          if (!plusFrame.current) {
            plusFrame.current = requestAnimationFrame(() => {
              plusFrame.current = 0;
              plusTrigger.current?.style.setProperty("--plus-y", plusY.current + "px");
            });
          }
        }}
        onPointerLeave={() => setNearLatestButton(false)}
        onKeyDown={(event) => {
          const chartFocused = event.target === chartContainerRef.current;
          if (chartFocused) stopChartScroll();
          if (chartFocused && (event.ctrlKey || event.metaKey)
            && !event.altKey && !event.defaultPrevented && !locked && !hidden && drawingsReady
            && tool === "Cross" && !anchorDragRef.current && !tradeDragRef.current && !inlineDraft) {
            const key = event.key.toLowerCase();
            if (key === "z" || key === "y") {
              event.preventDefault();
              if (!event.repeat && restoreMove(key === "y" || event.shiftKey ? "redo" : "undo")) {
                setActiveAnchor(null);
              }
              return;
            }
          }
          if (event.altKey && !event.shiftKey && !event.ctrlKey && chartFocused) {
            const key = event.key.toLowerCase();
            if (key === "r") scaleControl.fit();
            else if (key === "i") scaleControl.change({ invert: !display.invert });
            else if (key === "p" || key === "l") {
              const mode = key === "p" ? 2 : 1;
              scaleControl.change({ mode: display.mode === mode ? 0 : mode });
            } else return;
            event.preventDefault();
          }
          if (event.key === "Escape") {
            if (showObjects) {
              setShowObjects(false);
              chartContainerRef.current?.focus({ preventScroll: true });
              return;
            }
            if (tool === "Measure") lineStart.current = null;
            if ((tool === "Path" || tool === "Polyline") && draft.length >= DRAWING_POINTS[tool]) addDrawing(tool, draft);
            else {
              setInlineDraft(null);
              selectTool("Cross");
            }
          }
          if ((isOpenEnded(tool) || isShapeTool(tool) || isPatternTool(tool)) && event.target === chartContainerRef.current && !lineStart.current) {
            if (isOpenEnded(tool) && event.key === "Enter" && draft.length >= DRAWING_POINTS[tool]) addDrawing(tool, draft);
            if (event.key === "Backspace" && draft.length) {
              event.preventDefault();
              undoDrawingPoint();
            }
          }
          if (event.key === "Delete" && selected && event.target === chartContainerRef.current) removeSelected();
        }}>
        <ChartContextMenu
          captureLongPress={showValues || erasing || cursorMode === "Demonstration"}
          candles={candles} symbol={symbol} formatPrice={formatPrice}
          targetAt={(x, y) => targetAt(x - (chartRef.current?.priceScale("left").width() ?? 0), y)}
          drawings={removableCount} indicators={indicatorCount} indicatorsLocked={indicatorsLocked}
          cursorLocked={!!cursorTime} marksHidden={marksHidden}
          onReset={resetView} onPaste={pasteOnChart}
          onLockCursor={point => setCursorTime(point && { ...point, barOffset: Math.round(point.barOffset) })}
          onObjects={() => setShowObjects(true)}
          onRemoveDrawings={() => selectTool("Remove drawings")}
          onRemoveIndicators={removeIndicators}
          onToggleMarks={() => setMarksHidden(current => !current)}
          onSettings={onOpenSettings}
        >
          <div
            ref={chartContainerRef}
            data-cursor={zoom.active ?? cursorMode}
            className={`trading-chart ${zoom.active || tool === "Measure" || isEditorTool(tool) ? "touch-none" : ""}`}
            tabIndex={0}
            aria-label="Market chart"
            aria-keyshortcuts="Control+Z Control+Shift+Z Control+Y Meta+Z Meta+Shift+Z"
            onPointerDownCapture={event => {
              if (event.button === 0) event.currentTarget.focus({ preventScroll: true });
              handleAnchorPointer(event);
              if (event.defaultPrevented) gestures.cancelHold();
            }}
            onPointerMoveCapture={event => {
              setInvertMagnet(event.ctrlKey || event.metaKey);
              const bounds = event.currentTarget.getBoundingClientRect();
              pastePoint.current = { x: event.clientX - bounds.left - (chartRef.current?.priceScale("left").width() ?? 0), y: event.clientY - bounds.top };
              handleAnchorPointer(event);
            }}
            onCopy={event => {
              if (!selected) return;
              event.preventDefault();
              const text = "WOXB " + selected.tool + " #" + selected.id;
              copied.current = { text, drawing: selected };
              event.clipboardData.setData("text/plain", text);
            }}
            onPaste={event => {
              const pane = chartRef.current?.paneSize();
              if (!pane) return;
              const { x, y } = pastePoint.current ?? { x: pane.width / 2, y: pane.height / 2 };
              const target = targetAt(x, y);
              if (!target) return;
              event.preventDefault();
              pasteOnChart(event.clipboardData.getData("text/plain"), target);
            }}
            onPointerUpCapture={handleAnchorPointer}
            onPointerCancelCapture={handleAnchorPointer}
            onLostPointerCapture={(event) => {
              if (badgePressRef.current?.pointerId === event.pointerId) badgePressRef.current = null;
              if (zoom.active) return zoom.handlePointer(event);
              gestures.cancelHold();
              if (tool === "Measure" && lineStart.current) {
                setDraft([]);
                setPreviewPoint(null);
              }
              lineStart.current = null;
              if (brushRef.current.length) {
                brushRef.current = [];
                setDraft([]);
              }
              if (anchorDragRef.current?.pointerId === event.pointerId) anchorDragRef.current = null;
              if (tradeDragRef.current) handleAnchorPointer(event);
            }}
            onPointerLeave={(event) => {
              setInvertMagnet(false);
              gestures.cancelHold();
              if (!tradeDragRef.current) event.currentTarget.style.cursor = "";
              if (isEditorTool(tool) || tool === "Measure") setPreviewPoint(null);
              setActiveAnchor(null);
            }}
            onDoubleClick={event => {
              if (zoom.active || tool !== "Cross" || locked || hidden || erasing) return;
              const rect = event.currentTarget.getBoundingClientRect();
              const hit = renderDrawingsRef.current?.drawingAt(
                event.clientX - rect.left - (chartRef.current?.priceScale("left").width() ?? 0), event.clientY - rect.top);
              if (hit && !hit.locked && !isInlineAnnotation(hit.tool) && isAnnotationTool(hit.tool)) setAnnotation(hit);
            }}
            onPointerDown={handleDrawingDrag}
            onPointerMove={handleDrawingDrag}
            onPointerUp={handleDrawingDrag}
            onPointerCancel={handleDrawingDrag}
          />
        </ChartContextMenu>
        <div ref={zoom.box} className="chart-zoom-box" aria-hidden="true" hidden />
        {chartCandles.length > 0 && (
          <div ref={latestButtonRef} className="chart-jump-latest" data-near={nearLatestButton && hasNewerBars}>
            <TooltipProvider>
              <Tooltip>
                <TooltipTrigger render={<Button variant="outline" size="icon" type="button" />}
                  aria-label="Scroll to most recent bar" tabIndex={nearLatestButton && hasNewerBars ? 0 : -1}
                  onClick={scrollToLatest}>
                  <ChevronsRight aria-hidden="true" />
                </TooltipTrigger>
                <TooltipContent className="pointer-events-none">Scroll to most recent bar</TooltipContent>
              </Tooltip>
            </TooltipProvider>
          </div>
        )}
        <PriceScaleMenu control={scaleControl} trigger={scaleTrigger} countdown={chartDisplay.countdown} onCountdown={onCountdown} />
        {display.plus && <PriceActions trigger={plusTrigger} left={display.left} onAlert={onPriceAlert} onOrder={onOrderPanel}
          getTarget={() => {
            const pane = chartRef.current?.paneSize();
            if (!pane) return null;
            return targetAt(display.left ? 2 : pane.width - 2, Math.min(pane.height - 11, plusY.current ?? pane.height / 2));
          }}
          onLine={target => {
            selectTool("Cross");
            setHidden(false);
            addDrawing("Horizontal Line", [target.point]);
          }} />}
        {gestures.overlay}
        {chartDisplay.countdown && !priceChart && <span ref={countdownRef} role="timer" className="sr-only" aria-label="Time until candle close" />}
        {prefs.alerts && <AlertLines ref={syncAlerts} chart={chartRef} series={seriesRef} symbol={symbol}
          interactive={tool === "Cross" && !zoom.active && !erasing} />}
        <ChartHeader symbol={displaySymbol}
          timeframe={headerTimeframe}
          candle={showPrices ? chartCandles.at(-1) : undefined}
          signal={prefs.signals ? quotes[symbol]?.bid?.direction ?? "waiting" : undefined}
          ask={askSource ? quotes[symbol]?.ask?.price ?? null : undefined} />
        {priceChart && marketCandles.length > 0 && !chartCandles.length && (
          <div className="chart-status" role="status"><span>{priceChart === "lineBreak"
            ? "Waiting for the first Line Break bar" : !box ? "Waiting for ATR history"
            : priceChart === "pointFigure" ? "Waiting for the first Point & Figure box"
            : priceChart === "kagi" ? "Waiting for the first Kagi move" : "Waiting for the first Renko brick"}</span></div>
        )}
        {drawingsError && (
          <Button variant="outline" type="button" className="absolute bottom-16 right-3 z-10"
            title={drawingsError} onClick={retryDrawings}>
            Retry drawings
          </Button>
        )}
        {children}
        {order && draftEntry !== undefined && draftEntry > 0 && (
          <OrderPreview key={order.side} ref={syncDraft} order={order} entry={draftEntry}
            chart={chartRef} series={seriesRef} dragLines={tool === "Cross" && !erasing} />
        )}
        {!indicatorsHidden && <IndicatorLegend settings={settings} onChange={onSettingsChange} onOpenScript={onOpenScript}
          volumeLegend={volumeLegend} volumeTitle={volume24h?.title} />}
        {selected && selected.tool === "Table" && !selected.locked ? (
          <ChartTableEditor key={selected.id} drawing={selected} dark={theme === "dark"} editing={!!inlineDraft}
            container={tableInput} focused={focusedCell} initialCell={initialCell}
            onChange={cells => setInlineDraft({ ...selected, cells })}
            onDrag={({ box, corner }, dx, dy) => {
              const pane = chartRef.current?.paneSize();
              const cells = selected.cells;
              if (!pane || !cells || !pane.width || !pane.height) return;
              const { x, y, w, h } = resizeTableBox(box, corner, dx, dy, pane, cells[0].length, cells.length);
              const point = getPoint(x, y, false);
              if (!selected.screenAnchor && !point) return;
              const next = { ...selected };
              if (selected.screenAnchor) next.screenAnchor = { x: x / pane.width, y: y / pane.height };
              else if (point) next.points = [point];
              if (corner !== "move") next.tableCellSize = { width: w / cells[0].length, height: h / cells.length };
              if (inlineDraft) setInlineDraft(next);
              else setDrawings(current => current.map(d => d.id === next.id ? next : d));
            }}
            onFinish={closeInlineEditor} />
        ) : inlineDraft && textInk && (
          <Textarea key={inlineDraft.id} ref={textInput} className="chart-text-input" autoFocus
            aria-label={"Chart " + inlineDraft.tool.toLowerCase()} placeholder={inlineDraft.tool} rows={1} maxLength={400} spellCheck={false}
            style={{ color: textInk.textColor, fontSize: textInk.textSize, lineHeight: (textInk.textSize + 6) + "px" }}
            value={inlineDraft.text ?? ""}
            onChange={event => setInlineDraft({ ...inlineDraft, text: event.target.value })}
            onKeyDown={event => {
              event.stopPropagation();
              if (event.nativeEvent.isComposing) return;
              if (event.key === "Escape" || (event.key === "Enter" && !event.shiftKey)) {
                event.preventDefault();
                closeInlineEditor(event.key === "Escape");
              }
            }} />
        )}
        {editorDrawing && (
          <LineToolEditor
            key={editorDrawing.marker ? "marker" : "drawing"}
            drawing={editorDrawing}
            patternText={patternText}
            dark={theme === "dark"}
            onToggleAnchor={toggleLabelAnchor}
            onEditAnnotation={() => { if (selected) setAnnotation(selected); }}
            onChange={patch => {
              if (inlineDraft) {
                const next = { ...inlineDraft, ...patch };
                if (next.locked) finishInlineEdit(next);
                else {
                  setInlineDraft(next);
                  if (inlineDraft.tool !== "Table") requestAnimationFrame(focusInlineEditor);
                }
              } else if (editorDrawing.tool === "Table" && patch.cells) {
                setInitialCell(-1);
                setInlineDraft({ ...editorDrawing, ...patch });
              } else if (editorDrawing.id < 0) setProjectionStyle(patch.style);
              else setDrawings(current => current.map(d => d.id === selectedId ? { ...d, ...patch } : d));
            }}
            onDuplicate={() => {
              if (inlineDraft) finishInlineEdit();
              if (selected && (!inlineDraft || hasInlineContent(inlineDraft))) duplicateDrawing(selected);
            }}
            onRemove={removeSelected}
            onClose={() => { if (inlineDraft) finishInlineEdit(); setSelectedId(null); }}
          />
        )}

        {isOpenEnded(tool) ? (
          <div className="ghost-actions" role="group" aria-label={tool + " drawing"}>
            <span>{!draft.length ? "Click to start" : draft.length === 1 ? "Click to add points" : tool === "Polyline" ? "Click first point to close" : "Double-click to finish"}</span>
            {!!draft.length && <Button variant="unstyled" type="button" onClick={undoDrawingPoint} title="Undo last point (Backspace)">Undo</Button>}
            {draft.length >= DRAWING_POINTS[tool] && (
              <Button variant="unstyled" type="button" onClick={() => addDrawing(tool, draft)} title={"Finish " + tool + " (Enter)"}>Finish</Button>
            )}
            <Button variant="unstyled" type="button" aria-label={"Cancel " + tool} title={tool === "Path" || tool === "Polyline" ? "Cancel" : "Cancel (Esc)"} onClick={() => selectTool("Cross")}>×</Button>
          </div>
        ) : tool !== "Cross" && (
          <p className="pointer-events-none absolute right-16 top-2 rounded bg-[var(--terminal-card)] p-1 text-xs text-[var(--terminal-text)]">
            {tool === "Icon" && marker ? <><MarkerPreview {...marker} /> · Click to place (Esc to cancel)</>
              : tool === "Measure" ? draft.length ? "Click to finish · Esc to cancel" : "Click two points or drag to measure"
              : isFreehand(tool)
              ? isFreehand(tool) ? "Drag to draw" : "Drag to measure"
              : isPositionTool(tool)
                ? "Click to place the entry. Drag the anchors to adjust."
                : `${tool} · Point ${draft.length + 1} of ${DRAWING_POINTS[tool]}`}
          </p>
        )}

        {showObjects && (
          <ChartObjectTree symbol={displaySymbol} timeframe={timeframe} settings={settings}
            drawings={drawings} onSettingsChange={onSettingsChange}
            onClose={() => {
              setShowObjects(false);
              chartContainerRef.current?.focus({ preventScroll: true });
            }}
            onSelect={id => {
              selectTool("Cross");
              setHidden(false);
              setSelectedId(id);
              setShowObjects(false);
            }}
            onRemove={id => setDrawings(current => current.filter(d => d.id !== id))} />
        )}
      </div>
    </>
  );
}
