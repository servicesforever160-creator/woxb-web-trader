import ChartLoader from "./components/ChartLoader";
import { SelectionCheckbox } from "@/src/components/ui/data-table/selection-checkbox";
import { Label } from "@/src/components/ui/label";

import { Button } from "@/src/components/ui/button";
import "./ChartArea.css";
import { useCallback, useContext, useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import type { Candle, MarketQuotes, MarketTick } from "@/src/types/market";
import type { Trade, ChangePendingOrder, ChangeProtection, PendingTradeOrder, TradeSide } from "@/src/services/api/trade/trade.types";
import type { EstimateAccount } from "@/src/terminal/order-panel/protectionEstimate";
import type { OrderDraft } from "@/src/terminal/order-panel/useOrderDraft";
import { orderPrices } from "@/src/terminal/order-panel/orderPrices";
import { WorkspaceMenu, type Workspace } from "@/src/terminal/layout/WorkspaceMenu";
import type { Theme } from "@/src/terminal/hooks/useTheme";
import { fetchMarketHistory } from "@/src/terminal/utils/fetchMarketHistory";
import { Popover, PopoverContent, PopoverTrigger } from "@/src/components/ui/popover";
import ChartControls from "./components/ChartControls";
import TimeframePicker from "./components/TimeframePicker";
import ChartFooter from "./components/ChartFooter";
import { ArrowDownRight, ArrowUpRight, Camera, ChevronRight, CirclePlus, Ellipsis, LayoutGrid, Maximize, Minimize, Redo2, Rewind, Undo2, Zap } from "lucide-react";
import TradingChart, { type ChartHandle } from "./components/TradingChart";
import { DEFAULT_CHART_SETTINGS, TIMEFRAMES } from "./constants/chart";
import type { ChartHistory, ChartSettings, LiveCandle, Timeframe } from "./types/chart";
import type { ChartNavigation, ChartRange } from "./utils/chartNavigation";
import { applyMarketTick, mergeLiveCandles } from "./utils/liveCandles";
import { useChartSettings } from "./useChartSettings";
import { readPriceScale, selectedChartRange, writePriceScale } from "./utils/chartSettings";
import { indicatorChartSettings, replaceBuiltinIndicators } from "./chartIndicatorSettings";
import { ChartAlertsContext } from "@/src/terminal/alerts/components/ChartAlerts";
import { useScripts } from "@/src/terminal/scripts/ScriptWorkspace";
import { usePreferences } from "@/src/terminal/settings/useTerminalSettings";
import { addToast } from "@/src/components/ui/toast";
import { isViewMode } from "@/src/services/api/core/client";
import { displayPreferences, type ChartTemplate, type ChartView, type TemplateControls } from "@/src/terminal/layout/ChartTemplates";
import { savedDrawing, useChartDrawings } from "./useChartStorage";

type ChartAreaProps = {
  workspace: Workspace;
  onAddInstrument: () => void;
  onChartHistory: (symbol: string, candles: Candle[]) => void;
  accountId?: string;
  symbolId?: string;
  symbol: string;
  displaySymbol: string;
  order?: OrderDraft;
  orderHidden: boolean;
  expanded: boolean;
  setExpanded: (expanded: boolean) => void;
  onShowOrder: (side?: TradeSide) => void;
  theme: Theme;
  account: EstimateAccount;
  quotes: MarketQuotes;
  positions: ReadonlyMap<string, Trade>;
  pendingOrders: readonly PendingTradeOrder[];
  onChangeProtection: ChangeProtection;
  onChangePending: ChangePendingOrder;
  onCloseTrade?: (tradeId: string, orderType?: "market" | "pending") => void;
  subscribeToTicks: (listener: (tick: MarketTick) => void) => () => void;
};

export default function ChartArea(props: ChartAreaProps) {
  return <StoredChartArea key={JSON.stringify([props.accountId, props.symbolId, props.symbol])} {...props} />;
}

function StoredChartArea(props: ChartAreaProps) {
  const { workspace, accountId, symbolId, symbol, displaySymbol } = props;
  const [pendingTemplate, setPendingTemplate] = useState<ChartTemplate>();
  const scope = JSON.stringify([accountId, symbol]);
  const { prefs } = usePreferences();
  const saved = useChartSettings(scope, accountId, symbolId, prefs.source === "Ask" ? "ask" : "bid", workspace.chartDisplay.countdown);
  const interval = pendingTemplate?.chart.interval ?? saved.preferences.interval as Timeframe;
  const drawingKey = `woxb.chart.drawings.v1:${scope}:${interval}`;
  const chartType = saved.preferences.chartType as ChartSettings["type"];
  const { chartIndicators } = useScripts();
  const settings = useMemo(() => indicatorChartSettings(chartIndicators.items, chartType), [chartIndicators.items, chartType]);

  function setSettings(next: ChartSettings) {
    saved.update({ chartType: next.type });
    if (next.indicators !== settings.indicators || next.hiddenIndicators !== settings.hiddenIndicators
      || next.indicatorPeriods !== settings.indicatorPeriods || next.macdInputs !== settings.macdInputs) {
      chartIndicators.setItems((items) => replaceBuiltinIndicators(items, next));
    }
  }

  if (saved.loading) {
    return <ChartLoader symbol={displaySymbol} message="Loading chart settings…" />;
  }

  return (
    <DrawingSession
      {...props}
      key={drawingKey}
      drawingKey={drawingKey}
      pendingTemplate={pendingTemplate}
      setPendingTemplate={setPendingTemplate}
      interval={interval}
      onIntervalChange={next => {
        if (next !== interval) saved.update({ interval: next, selectedRange: null });
      }}
      saved={saved}
      settings={settings}
      onSettingsChange={setSettings}
    />
  );
}

type SessionProps = ChartAreaProps & {
  interval: Timeframe;
  onIntervalChange: (interval: Timeframe) => void;
  settings: ChartSettings;
  onSettingsChange: (settings: ChartSettings) => void;
  saved: ReturnType<typeof useChartSettings>;
  setPendingTemplate: (template?: ChartTemplate) => void;
};

// Load the destination timeframe's drawing revision before replacing any chart state.
function DrawingSession({ drawingKey, pendingTemplate, ...props }: SessionProps & {
  drawingKey: string;
  pendingTemplate?: ChartTemplate;
}) {
  const { accountId, symbolId, interval, workspace, saved, setPendingTemplate } = props;
  const drawingState = useChartDrawings(drawingKey, accountId, symbolId, interval);
  const scripts = useScripts();
  const { update } = usePreferences();
  const [initialView, setInitialView] = useState<ChartView>();
  const { ready, error } = drawingState;
  const restore = useEffectEvent((template: ChartTemplate) => {
    setPendingTemplate();
    if (!ready || !scripts.chartIndicators.ready || saved.loadError || isViewMode()) {
      addToast({ type: "error", title: "Could not load chart data. Template was not applied." });
      return;
    }
    if (scripts.chartLocks.drawings || scripts.chartLocks.indicators || drawingState.drawings.some(d => d.locked)) {
      addToast({ type: "error", title: "Unlock drawings and indicators on the saved timeframe first." });
      return;
    }
    drawingState.replaceDrawings(template.drawings);
    scripts.restoreIndicators(template.indicators);
    saved.update(template.chart);
    setInitialView(template.view);
    update(template.display);
    if (workspace.preference !== template.theme) workspace.selectTheme(template.theme);
    workspace.applyLayout(template.layout);
    props.setExpanded(template.expanded);
    addToast({ type: "success", title: `Applied ${template.name}` });
  });
  useEffect(() => {
    if (!pendingTemplate || (!ready && !error)) return;
    const frame = requestAnimationFrame(() => restore(pendingTemplate));
    return () => cancelAnimationFrame(frame);
  }, [pendingTemplate, ready, error]);

  if (pendingTemplate) return <ChartLoader symbol={props.displaySymbol} message="Applying template…" />;
  return <ChartSession {...props} drawingState={drawingState} initialView={initialView} />;
}

function ChartSession({
  workspace,
  onAddInstrument,
  onChartHistory,
  drawingState,
  initialView,
  setPendingTemplate,
  accountId,
  symbolId,
  symbol,
  displaySymbol,
  order,
  orderHidden,
  expanded,
  setExpanded,
  onShowOrder: showOrderPanel,
  theme,
  positions,
  pendingOrders,
  onChangePending,
  account,
  quotes,
  onChangeProtection,
  onCloseTrade,
  interval,
  onIntervalChange,
  settings,
  onSettingsChange,
  subscribeToTicks,
  saved,
}: SessionProps & {
  drawingState: ReturnType<typeof useChartDrawings>;
  initialView?: ChartView;
}) {
  const chart = useRef<ChartHandle>(null);
  const alerts = useContext(ChartAlertsContext);
  const scripts = useScripts();
  const { prefs, update } = usePreferences();
  const { showOhlc: showPrices, showRangeToolbar: showRanges, priceScale, priceSource } = saved.preferences;
  const display = useMemo(() => readPriceScale(priceScale), [priceScale]);
  const countdown = workspace.activeLayoutReady
    ? workspace.chartDisplay.countdown
    : priceScale.labels.countdownToBarClose;
  const chartDisplay = { ...workspace.chartDisplay, countdown };
  const [initialViewport] = useState(() => initialView ? initialView.viewport : saved.initialViewport);
  const previousSource = useRef(prefs.source);
  const previousCountdown = useRef(workspace.chartDisplay.countdown);

  function setCountdown(checked: boolean) {
    saved.update(current => ({
      priceScale: {
        ...current.priceScale,
        labels: { ...current.priceScale.labels, countdownToBarClose: checked },
      },
    }));
  }

  function setSource(source: "bid" | "ask") {
    saved.update(current => ({
      priceSource: source,
      priceScale: {
        ...current.priceScale,
        lines: { ...current.priceScale.lines, ask: source === "ask" },
      },
    }));
  }

  const syncStoredSource = useEffectEvent(() => {
    const source = priceSource === "ask" ? "Ask" : "Bid";
    if (prefs.source !== source) update({ source });
  });

  useEffect(() => {
    syncStoredSource();
  }, []);

  const syncWorkspace = useEffectEvent(() => {
    if (previousSource.current !== prefs.source) {
      previousSource.current = prefs.source;
      const source = prefs.source === "Ask" ? "ask" : "bid";
      if (source !== priceSource) setSource(source);
    }
    if (previousCountdown.current !== workspace.chartDisplay.countdown) {
      previousCountdown.current = workspace.chartDisplay.countdown;
      setCountdown(workspace.chartDisplay.countdown);
    }
  });

  useEffect(() => {
    syncWorkspace();
  }, [prefs.source, workspace.chartDisplay.countdown]);

  useEffect(() => {
    chart.current?.captureViewport();
  }, [saved.preferences]);

  const chartWorkspace: Workspace = {
    ...workspace,
    chartDisplay,
    setChartDisplay(change) {
      const next = typeof change === "function" ? change(chartDisplay) : change;
      setCountdown(next.countdown);
      workspace.setChartDisplay(next);
    },
    captureLayout: () => ({ ...workspace.captureLayout(), chartDisplay }),
    applyLayout(layout) {
      setCountdown(layout.chartDisplay?.countdown ?? false);
      workspace.applyLayout(layout);
    },
  };

  function openScript(id?: string) {
    setExpanded(false);
    scripts.open(id);
  }
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [showActions, setShowActions] = useState(false);
  const setShowPrices = (showOhlc: boolean) => saved.update({ showOhlc });
  const setShowRanges = (showRangeToolbar: boolean) => saved.update({ showRangeToolbar });
  const [past, setPast] = useState<ChartSettings[]>([]);
  const [future, setFuture] = useState<ChartSettings[]>([]);

  function canRestore(next?: ChartSettings) {
    if (!next) return false;
    if (!scripts.chartLocks.indicators) return true;
    // Chart type changes are still allowed while the indicator setup is locked.
    return JSON.stringify([settings.indicators, settings.indicatorPeriods, settings.macdInputs])
      === JSON.stringify([next.indicators, next.indicatorPeriods, next.macdInputs]);
  }

  function changeSettings(next: ChartSettings) {
    setPast([...past.slice(-29), settings]);
    setFuture([]);
    onSettingsChange(next);
  }

  const [history, setHistory] = useState<ChartHistory>();
  useEffect(() => {
    if (history && "candles" in history) onChartHistory(symbol, history.candles);
  }, [history, symbol, onChartHistory]);
  const [liveCandles, setLiveCandles] = useState<LiveCandle[]>([]);
  const [pageError, setPageError] = useState("");
  const requestRef = useRef<AbortController | null>(null);
  const historicalCandlesRef = useRef<Candle[]>([]);
  const historyExhaustedRef = useRef(false);
  const pagingRef = useRef<Promise<void> | null>(null);
  const navigationRequestRef = useRef<AbortController | null>(null);
  const [historyAttempt, setHistoryAttempt] = useState(0);
  const [navigation, setNavigation] = useState<ChartNavigation>();
  const [loadingRange, setLoadingRange] = useState(false);
  const [navigationMessage, setNavigationMessage] = useState("");
  const intervalSeconds = TIMEFRAMES[interval].seconds;
  const retainLive = settings.indicators.includes("volume24h") && !settings.hiddenIndicators?.includes("volume24h")
    ? 100 + Math.ceil(86400 / intervalSeconds) : 100;

  useEffect(() => subscribeToTicks((tick) => {
    if (tick.symbol === symbol) {
      setLiveCandles((current) => applyMarketTick(current, tick, intervalSeconds, retainLive));
    }
  }), [subscribeToTicks, symbol, intervalSeconds, retainLive]);

  const fetchOlderPage = useCallback(async (cursor: number, signal: AbortSignal, outputSize?: number) => {
    const page = await fetchMarketHistory(symbol, interval, cursor, signal, outputSize);

    // The history cursor can include the candle already at the start of the chart.
    return page.filter((candle) => Date.parse(candle.date) < cursor);
  }, [symbol, interval]);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    requestRef.current = controller;

    async function loadHistory() {
      const recent = await fetchMarketHistory(symbol, interval, undefined, signal);
      if (!initialViewport) return recent;

      const pages = [recent];
      const start = Date.parse(initialViewport.time.anchorBarTime);
      let oldest = recent[0];
      while (oldest && Date.parse(oldest.date) > start && !signal.aborted) {
        const older = await fetchOlderPage(Date.parse(oldest.date), signal, 1000);
        if (!older.length) {
          historyExhaustedRef.current = true;
          break;
        }
        pages.push(older);
        oldest = older[0];
      }
      return pages.reverse().flat();
    }

    loadHistory().then(
      (candles) => {
        if (controller.signal.aborted) return;

        historicalCandlesRef.current = candles;
        setHistory({ candles });
      },
      (error: unknown) => {
        if (controller.signal.aborted) return;

        const message = error instanceof Error
          ? error.message
          : "Unable to load market history.";
        setHistory({ error: message });
      },
    );

    return () => {
      controller.abort();
    };
  }, [symbol, interval, fetchOlderPage, initialViewport, historyAttempt]);

  const loadOlder = useCallback(() => {
    const signal = requestRef.current?.signal;
    const oldest = historicalCandlesRef.current[0];
    if (!signal || signal.aborted || !oldest || historyExhaustedRef.current
      || pagingRef.current || navigationRequestRef.current) return;

    setPageError("");
    pagingRef.current = fetchOlderPage(Date.parse(oldest.date), signal).then(
      (older) => {
        if (signal.aborted) return;

        if (!older.length) {
          historyExhaustedRef.current = true;
          return;
        }

        const candles = [...older, ...historicalCandlesRef.current];
        historicalCandlesRef.current = candles;
        setHistory({ candles });
      },
      (error: unknown) => {
        if (!signal.aborted) {
          setPageError(error instanceof Error ? error.message : "Unable to load older candles.");
        }
      },
    ).finally(() => {
      pagingRef.current = null;
    });
  }, [fetchOlderPage]);

  async function navigate(target: ChartNavigation, preset?: ChartRange) {
    const sessionSignal = requestRef.current?.signal;
    if (!sessionSignal || sessionSignal.aborted || navigationRequestRef.current) return;

    const controller = new AbortController();
    navigationRequestRef.current = controller;
    const signal = AbortSignal.any([sessionSignal, controller.signal]);
    const start = target.type === "date" ? target.time : target.type === "range" ? target.from : -Infinity;
    const pages: Candle[][] = [];

    setLoadingRange(true);
    setNavigationMessage("");
    setPageError("");

    try {
      await pagingRef.current;
      let oldest = historicalCandlesRef.current[0];

      while (oldest && Date.parse(oldest.date) > start && !historyExhaustedRef.current && !signal.aborted) {
        const older = await fetchOlderPage(Date.parse(oldest.date), signal, 1000);
        if (signal.aborted) return;

        if (!older.length) {
          historyExhaustedRef.current = true;
          break;
        }

        pages.push(older);
        oldest = older[0];
      }

      if (signal.aborted) return;

      if (target.type === "range") {
        const inRange = (candle: Candle) => {
          const time = Date.parse(candle.date);
          return time >= target.from && time <= target.to;
        };

        if (!pages.some((page) => page.some(inRange)) && !liveCandles.some(inRange)
          && !historicalCandlesRef.current.some(inRange)) {
          setNavigationMessage("No candles are available for that range.");
          return;
        }
      }

      if (oldest && start < Date.parse(oldest.date) && target.type !== "all") {
        setNavigationMessage("Showing the available history.");
      }

      setNavigation({ ...target });
      saved.update({ selectedRange: selectedChartRange(target, preset) });
    } catch (error) {
      if (!signal.aborted) {
        setNavigationMessage(error instanceof Error ? error.message : "Unable to load the selected range.");
      }
    } finally {
      if (!sessionSignal.aborted) {
        if (pages.length) {
          const history = [...pages.reverse().flat(), ...historicalCandlesRef.current];
          historicalCandlesRef.current = history;
          setHistory({ candles: history });
        }
        setLoadingRange(false);
      }
      navigationRequestRef.current = null;
    }
  }

  const candles = useMemo(() => {
    if (!history) return [];

    const historicalCandles = "candles" in history ? history.candles : [];
    return mergeLiveCandles(historicalCandles, liveCandles);
  }, [history, liveCandles]);

  const latest = candles.at(-1);
  const panelHidden = orderHidden || expanded;
  const prices = panelHidden ? orderPrices(quotes[symbol]) : null;

  const historyError = history && "error" in history ? history.error : null;
  const [viewOnly] = useState(isViewMode);
  const templates: TemplateControls = {
    accountId,
    storageKey: "woxb.chart.templates.v1:" + JSON.stringify([accountId, symbolId ?? symbol]),
    symbol: displaySymbol,
    viewOnly,
    unavailable: saved.loadError || (!workspace.activeLayoutReady || !drawingState.ready || !scripts.chartIndicators.ready
      ? "Wait for chart settings, drawings and indicators to load." : ""),
    locked: scripts.chartLocks.drawings || scripts.chartLocks.indicators,
    capture: name => ({
      name,
      expanded,
      layout: chartWorkspace.captureLayout(),
      theme: workspace.preference,
      display: displayPreferences(prefs),
      chart: { ...saved.preferences, interval },
      view: chart.current!.captureView(),
      drawings: drawingState.drawings.map(savedDrawing),
      indicators: scripts.activeIndicators,
    }),
    apply: setPendingTemplate,
  };

  return (
    <div className="chart-container" data-expanded={expanded}>
      <div className="chart-header">
        <div className="chart-commands" data-actions={showActions || settingsOpen}>
          <div className="chart-tools" role="group" aria-label="Chart tools">
            <Button variant="ghost" size="icon-sm" className="icon-button" title="Add instrument" aria-label="Add instrument"
              aria-haspopup="dialog" onClick={onAddInstrument}><CirclePlus /></Button>
            <TimeframePicker interval={interval} onChange={onIntervalChange} />
            <ChartControls settings={settings} onChange={changeSettings} onOpenScript={openScript}
              chart={{ symbol, interval, theme }} />
            <Button variant="ghost" size="icon-sm" className="icon-button" title="Chart ranges" aria-label="Chart ranges" aria-pressed={showRanges}
              onClick={() => setShowRanges(!showRanges)}><LayoutGrid /></Button>
            <Button variant="ghost" size="icon-sm" className="icon-button chart-rewind" title="Previous chart range" aria-label="Previous chart range"
              disabled={!latest || loadingRange} onClick={() => chart.current?.previousRange()}><Rewind /></Button>
            <Button variant="ghost" size="icon-sm" className="icon-button" title="Undo chart settings" aria-label="Undo chart settings" disabled={!canRestore(past.at(-1))}
              onClick={() => {
                setFuture([settings, ...future]);
                onSettingsChange(past[past.length - 1]);
                setPast(past.slice(0, -1));
              }}><Undo2 /></Button>
            <Button variant="ghost" size="icon-sm" className="icon-button" title="Redo chart settings" aria-label="Redo chart settings" disabled={!canRestore(future[0])}
              onClick={() => {
                setPast([...past, settings]);
                onSettingsChange(future[0]);
                setFuture(future.slice(1));
              }}><Redo2 /></Button>
          </div>
          <div className="chart-actions" role="group" aria-label="Chart actions">
            <WorkspaceMenu workspace={chartWorkspace} templates={templates} onApply={() => setExpanded(false)} />
            <WorkspaceMenu workspace={chartWorkspace} templates={templates} saveShortcut onApply={() => setExpanded(false)} />
            <Popover open={settingsOpen} onOpenChange={setSettingsOpen}>
              <PopoverTrigger className="icon-button chart-quick-tools" title="Chart settings and price alerts" aria-label="Chart settings and price alerts">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M8 4.5a7.6 7.6 0 1 0 9.8 8.3M15.6 17.1l5.5 5.5" />
                  <path d="M14 1.4 9 9h3.8l-.5 5.4 5.8-7.6h-4.2l.6-5.2a.27.27 0 0 0-.5-.2Z" />
                </svg>
              </PopoverTrigger>
              <PopoverContent align="end" className="w-56 text-sm">
                {alerts && (
                  <Button variant="ghost" size="sm" className="justify-start" onClick={() => {
                    setSettingsOpen(false);
                    setExpanded(false);
                    alerts.openPanel();
                  }}><Zap /> Price alerts</Button>
                )}
                <Label inline className="flex items-center gap-2">
                  <SelectionCheckbox checked={showPrices} onCheckedChange={setShowPrices} />
                  Show OHLC prices
                </Label>
                <Label inline className="flex items-center gap-2">
                  <SelectionCheckbox checked={showRanges} onCheckedChange={setShowRanges} />
                  Show time ranges
                </Label>
                <Button variant="link" size="sm" className="text-left underline" disabled={scripts.chartLocks.indicators} onClick={() => {
                  if (scripts.hasCustomIndicators) scripts.remove();
                  changeSettings(DEFAULT_CHART_SETTINGS);
                }}>Reset chart and indicators</Button>
              </PopoverContent>
            </Popover>
            <Button variant="ghost" size="icon-sm" className="icon-button chart-download" title="Download chart" aria-label="Download chart"
              onClick={() => chart.current?.download()}><Camera /></Button>
            <Button variant="ghost" size="icon-sm" className="icon-button" title="Expand or restore chart" aria-label="Expand or restore chart"
              aria-pressed={expanded} onClick={() => setExpanded(!expanded)}>{expanded ? <Minimize /> : <Maximize />}</Button>
          </div>
        </div>
        <Button variant="ghost" size="icon-sm" className="icon-button chart-more" title="More chart tools"
          aria-label="More chart tools" aria-pressed={showActions || settingsOpen}
          onClick={() => setShowActions(!showActions)}><Ellipsis /></Button>
        {prices && (
          <div className="chart-quotes" role="group" aria-label={displaySymbol + " order shortcuts"}>
            <Button variant="unstyled" type="button" className="chart-sell" title="Open sell order panel"
              onClick={() => showOrderPanel("Sell")}>
              <span><ArrowDownRight aria-hidden />Sell</span>
              <strong className="woxb-metric-value">{prices.sell}</strong>
            </Button>
            <span className="chart-spread woxb-metric-label" title="Spread">{prices.spread}</span>
            <Button variant="unstyled" type="button" className="chart-buy" title="Open buy order panel"
              onClick={() => showOrderPanel("Buy")}>
              <span>Buy<ArrowUpRight aria-hidden /></span>
              <strong className="woxb-metric-value">{prices.buy}</strong>
            </Button>
            {!expanded && (
              <Button variant="ghost" size="icon-sm" type="button" className="icon-button" title="Show order panel" aria-label="Show order panel"
                onClick={() => showOrderPanel()}><ChevronRight /></Button>
            )}
          </div>
        )}
        <Button variant="unstyled" type="button" className="chart-source" aria-label="Switch chart price source"
          title={priceSource === "ask" ? "Live Ask price. Candles use Bid." : "Bid price"}
          onClick={() => {
            const next = priceSource === "bid" ? "ask" : "bid";
            setSource(next);
            update({ source: next === "ask" ? "Ask" : "Bid" });
          }}>{priceSource === "ask" ? "Ask" : "Bid"}</Button>
      </div>

      <div className="chart-body">
        <TradingChart
          displaySymbol={displaySymbol}
          timeframe={TIMEFRAMES[interval].label}
          showPrices={showPrices}
          chartDisplay={chartDisplay}
          onCountdown={(checked) => {
            setCountdown(checked);
            workspace.setChartDisplay((current) => ({ ...current, countdown: checked }));
          }}
          priceSource={priceSource}
          scaleOptions={display}
          scaleRatio={priceScale.lockPriceToBarRatio}
          onScaleOptions={options => saved.update(current => ({
            priceScale: {
              ...writePriceScale(options, current.priceScale.labels.countdownToBarClose),
              autoFit: current.priceScale.autoFit,
              lockPriceToBarRatio: current.priceScale.lockPriceToBarRatio,
              reference: display.mode === options.mode ? current.priceScale.reference : undefined,
            },
          }))}
          onScaleRatio={ratio => saved.update(current => ({ priceScale: { ...current.priceScale, lockPriceToBarRatio: ratio } }))}
          initialViewport={initialViewport}
          onViewportChange={(viewport, interacted) => saved.captureViewport(interval, viewport, interacted)}
          onPriceAlert={alerts ? price => { setExpanded(false); alerts.createAt(price); } : undefined}
          onOrderPanel={panelHidden ? () => showOrderPanel() : undefined}
          ref={chart}
          onOpenScript={openScript}
          drawingState={drawingState}
          initialView={initialView}
          accountId={accountId}
          intervalSeconds={intervalSeconds}
          symbol={symbol}
          theme={theme}
          candles={candles}
          settings={settings}
          onSettingsChange={changeSettings}
          order={order}
          onOpenSettings={() => setSettingsOpen(true)}
          navigation={navigation}
          positions={positions}
          pendingOrders={pendingOrders}
          onChangePending={onChangePending}
          account={account}
          quotes={quotes}
          onChangeProtection={onChangeProtection}
          onCloseTrade={onCloseTrade}
          onLoadOlder={loadOlder}
        >
          {scripts.chartIndicators.error && (
            <Button variant="outline" type="button" className="absolute bottom-8 right-3 z-10"
              title={scripts.chartIndicators.error} onClick={scripts.chartIndicators.retry}>
              Retry applied indicators
            </Button>
          )}
          {!history ? (
            <ChartLoader symbol={displaySymbol} message="Loading market history…" />
          ) : (historyError || candles.length === 0) && (
            <div className="chart-status" role="status">
              <span>{historyError ?? "No market history available."}</span>
              {historyError && <Button variant="outline" size="xs" onClick={() => {
                setHistory(undefined);
                setHistoryAttempt(attempt => attempt + 1);
              }}>Retry history</Button>}
            </div>
          )}
          {(saved.loadError || saved.saveError) && (
            <Button variant="outline" type="button" className="absolute bottom-16 right-3 z-10"
              title={saved.loadError || saved.saveError} onClick={saved.loadError ? saved.retryLoad : saved.retrySave}>
              {saved.loadError ? "Retry loading chart settings" : "Retry saving chart settings"}
            </Button>
          )}
          {pageError && (
            <Button variant="unstyled"
              type="button"
              className="absolute bottom-8 left-3 z-10 rounded bg-[var(--terminal-card)] p-2 text-xs text-[var(--terminal-text)]"
              onClick={loadOlder}
            >
              {pageError} Retry
            </Button>
          )}
        </TradingChart>
      </div>
      {(showRanges || loadingRange || navigationMessage) && <ChartFooter
        latest={latest ? Date.parse(latest.date) : undefined}
        loading={loadingRange}
        message={navigationMessage}
        onNavigate={navigate}
        selectedRange={saved.preferences.selectedRange}
        onCancel={() => navigationRequestRef.current?.abort()}
      />}
    </div>
  );
}
