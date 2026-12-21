import { Spinner } from "@/src/components/ui/spinner";
import { SelectionCheckbox } from "@/src/components/ui/data-table/selection-checkbox";
import { Label } from "@/src/components/ui/label";

import { Button } from "@/src/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/src/components/ui/select";
import "./ChartArea.css";
import { useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { Candle, MarketQuote, MarketQuotes, MarketTick } from "@/src/types/market";
import type { Trade, ChangeProtection, TradeSide } from "@/src/services/api/trade/trade.types";
import type { EstimateAccount } from "@/src/terminal/order-panel/protectionEstimate";
import type { OrderDraft } from "@/src/terminal/order-panel/useOrderDraft";
import { orderPrices } from "@/src/terminal/order-panel/orderPrices";
import type { ChartDisplay } from "@/src/terminal/layout/workspaceLayouts";
import type { Theme } from "@/src/terminal/hooks/useTheme";
import { fetchMarketHistory } from "@/src/terminal/utils/fetchMarketHistory";
import { Popover, PopoverContent, PopoverTrigger } from "@/src/components/ui/popover";
import ChartControls from "./components/ChartControls";
import ChartFooter from "./components/ChartFooter";
import ChartHeader from "./components/ChartHeader";
import { Camera, ChevronRight, LayoutGrid, Maximize, Minimize, Redo2, Settings, Undo2 } from "lucide-react";
import TradingChart, { type ChartHandle } from "./components/TradingChart";
import { DEFAULT_CHART_SETTINGS, TIMEFRAMES } from "./constants/chart";
import type { ChartHistory, ChartSettings, LiveCandle, Timeframe } from "./types/chart";
import type { ChartNavigation } from "./utils/chartNavigation";
import { applyMarketTick, mergeLiveCandles } from "./utils/liveCandles";
import { useChartPreference } from "./useChartStorage";
import { ChartAlertsContext } from "@/src/terminal/alerts/ChartAlerts";
import { useScripts } from "@/src/terminal/scripts/ScriptWorkspace";
import { usePreferences } from "@/src/terminal/settings/useTerminalSettings";

type ChartAreaProps = {
  chartDisplay: ChartDisplay;
  onCountdown: (checked: boolean) => void;
  onChartHistory: (symbol: string, candles: Candle[]) => void;
  accountId?: string;
  symbol: string;
  displaySymbol: string;
  order?: OrderDraft;
  orderShortcut?: { quote?: MarketQuote; onShow: (side?: TradeSide) => void };
  theme: Theme;
  account: EstimateAccount;
  quotes: MarketQuotes;
  positions: ReadonlyMap<string, Trade>;
  onChangeProtection: ChangeProtection;
  subscribeToTicks: (listener: (tick: MarketTick) => void) => () => void;
};

export default function ChartArea({
  chartDisplay,
  onCountdown,
  onChartHistory,
  accountId,
  symbol,
  displaySymbol,
  order,
  orderShortcut,
  theme,
  positions,
  account,
  quotes,
  onChangeProtection,
  subscribeToTicks,
}: ChartAreaProps) {
  const scope = JSON.stringify([accountId, symbol]);
  const [savedInterval, setInterval] = useChartPreference(`woxb.chart.interval:${scope}`, "5min");
  const interval = Object.hasOwn(TIMEFRAMES, savedInterval) ? savedInterval as Timeframe : "5min";
  const drawingKey = `woxb.chart.drawings.v1:${scope}:${interval}`;
  const [settings, setSettings] = useState(DEFAULT_CHART_SETTINGS);

  return (
    <ChartSession
      chartDisplay={chartDisplay}
      onCountdown={onCountdown}
      onChartHistory={onChartHistory}
      key={drawingKey}
      drawingKey={drawingKey}
      symbol={symbol}
      displaySymbol={displaySymbol}
      order={order}
      orderShortcut={orderShortcut}
      theme={theme}
      positions={positions}
      account={account}
      quotes={quotes}
      onChangeProtection={onChangeProtection}
      subscribeToTicks={subscribeToTicks}
      interval={interval}
      onIntervalChange={setInterval}
      settings={settings}
      onSettingsChange={setSettings}
    />
  );
}

function ChartSession({
  chartDisplay,
  onCountdown,
  onChartHistory,
  drawingKey,
  symbol,
  displaySymbol,
  order,
  orderShortcut,
  theme,
  positions,
  account,
  quotes,
  onChangeProtection,
  interval,
  onIntervalChange,
  settings,
  onSettingsChange,
  subscribeToTicks,
}: ChartAreaProps & {
  drawingKey: string;
  interval: Timeframe;
  onIntervalChange: (interval: Timeframe) => void;
  settings: ChartSettings;
  onSettingsChange: (settings: ChartSettings) => void;
}) {
  const chart = useRef<ChartHandle>(null);
  const alerts = useContext(ChartAlertsContext);
  const [expanded, setExpanded] = useState(false);
  const scripts = useScripts();
  const { prefs, update } = usePreferences();
  function openScript(id?: string) {
    setExpanded(false);
    scripts.open(id);
  }
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [showPrices, setShowPrices] = useState(true);
  const [showRanges, setShowRanges] = useState(false);
  const [past, setPast] = useState<ChartSettings[]>([]);
  const [future, setFuture] = useState<ChartSettings[]>([]);

  function changeSettings(next: ChartSettings) {
    setPast([...past.slice(-29), settings]);
    setFuture([]);
    onSettingsChange(next);
  }

  useEffect(() => {
    if (!expanded) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") setExpanded(false);
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [expanded]);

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
  const [navigation, setNavigation] = useState<ChartNavigation>();
  const [loadingRange, setLoadingRange] = useState(false);
  const [navigationMessage, setNavigationMessage] = useState("");
  const intervalSeconds = TIMEFRAMES[interval].seconds;

  useEffect(() => subscribeToTicks((tick) => {
    if (tick.symbol === symbol) {
      setLiveCandles((current) => applyMarketTick(current, tick, intervalSeconds));
    }
  }), [subscribeToTicks, symbol, intervalSeconds]);

  useEffect(() => {
    const controller = new AbortController();
    requestRef.current = controller;

    fetchMarketHistory(symbol, interval, undefined, controller.signal).then(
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
  }, [symbol, interval]);

  const fetchOlderPage = useCallback(async (cursor: number, signal: AbortSignal, outputSize?: number) => {
    const page = await fetchMarketHistory(symbol, interval, cursor, signal, outputSize);

    // The history cursor can include the candle already at the start of the chart.
    return page.filter((candle) => Date.parse(candle.date) < cursor);
  }, [symbol, interval]);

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

  async function navigate(target: ChartNavigation) {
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
  const prices = orderShortcut && orderPrices(orderShortcut.quote);

  function showOrderPanel(side?: TradeSide) {
    setExpanded(false);
    orderShortcut?.onShow(side);
  }

  const status = !history
    ? "Loading market history…"
    : "error" in history
      ? history.error
      : candles.length === 0
        ? "No market history available."
        : null;

  return (
    <div className="chart-container" data-expanded={expanded}>
      <div className="chart-header">
        <div className="chart-tools">
          <Select
            value={interval}
            onValueChange={(value) => {
              if (value !== null) onIntervalChange(value);
            }}
          >
            <SelectTrigger aria-label="Chart timeframe" size="sm" className="chart-timeframe">
              <SelectValue>{TIMEFRAMES[interval].label}</SelectValue>
            </SelectTrigger>
            <SelectContent>
              {Object.entries(TIMEFRAMES).map(([value, { label }]) => (
                <SelectItem key={value} value={value}>{label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <ChartControls settings={settings} onChange={changeSettings} onOpenScript={openScript} />
          <Button variant="ghost" size="icon-sm" className="icon-button" title="Chart ranges" aria-label="Chart ranges" aria-pressed={showRanges}
            onClick={() => setShowRanges(!showRanges)}><LayoutGrid /></Button>
          <Button variant="ghost" size="icon-sm" className="icon-button" title="Undo chart settings" aria-label="Undo chart settings" disabled={!past.length}
            onClick={() => {
              setFuture([settings, ...future]);
              onSettingsChange(past[past.length - 1]);
              setPast(past.slice(0, -1));
            }}><Undo2 /></Button>
          <Button variant="ghost" size="icon-sm" className="icon-button" title="Redo chart settings" aria-label="Redo chart settings" disabled={!future.length}
            onClick={() => {
              setPast([...past, settings]);
              onSettingsChange(future[0]);
              setFuture(future.slice(1));
            }}><Redo2 /></Button>
        </div>
          <Button variant="ghost" size="icon-sm" className="icon-button chart-download" title="Download chart" aria-label="Download chart"
            onClick={() => chart.current?.download()}><Camera /></Button>
          {prices && (
            <div className="chart-quotes" role="group" aria-label={displaySymbol + " order shortcuts"}>
              <Button variant="unstyled" type="button" className="chart-sell" title="Open sell order panel"
                onClick={() => showOrderPanel("Sell")}>
                Sell <span>{prices.sell}</span>
              </Button>
              <span className="chart-spread" title="Spread">{prices.spread}</span>
              <Button variant="unstyled" type="button" className="chart-buy" title="Open buy order panel"
                onClick={() => showOrderPanel("Buy")}>
                Buy <span>{prices.buy}</span>
              </Button>
              <Button variant="ghost" size="icon-sm" type="button" className="icon-button" title="Show order panel" aria-label="Show order panel"
                onClick={() => showOrderPanel()}><ChevronRight /></Button>
            </div>
          )}
          <Button variant="ghost" size="icon-sm" className="icon-button" title="Expand or restore chart" aria-label="Expand or restore chart"
            aria-pressed={expanded} onClick={() => setExpanded(!expanded)}>{expanded ? <Minimize /> : <Maximize />}</Button>
        <Button variant="unstyled" type="button" className="chart-source" aria-label="Switch chart price source"
          title={prefs.source === "Ask" ? "Live Ask line. Candles use Bid." : "Bid price"}
          onClick={() => update({ source: prefs.source === "Bid" ? "Ask" : "Bid" })}>{prefs.source}</Button>
          <Popover open={settingsOpen} onOpenChange={setSettingsOpen}>
            <PopoverTrigger className="icon-button" title="Chart settings" aria-label="Chart settings"><Settings /></PopoverTrigger>
            <PopoverContent align="end" className="w-56 text-sm">
              <Label inline className="flex items-center gap-2">
                <SelectionCheckbox checked={showPrices} onCheckedChange={setShowPrices} />
                Show OHLC prices
              </Label>
              <Label inline className="flex items-center gap-2">
                <SelectionCheckbox checked={showRanges} onCheckedChange={setShowRanges} />
                Show time ranges
              </Label>
              <Button variant="link" size="sm" className="text-left underline" onClick={() => {
                if (scripts.applied.length) scripts.remove();
                changeSettings(DEFAULT_CHART_SETTINGS);
              }}>Reset chart and indicators</Button>
            </PopoverContent>
          </Popover>
      </div>

      <div className="chart-body">
        <TradingChart
          chartDisplay={chartDisplay}
          onCountdown={onCountdown}
          onPriceAlert={alerts ? price => { setExpanded(false); alerts.createAt(price); } : undefined}
          onOrderPanel={orderShortcut || expanded ? () => showOrderPanel() : undefined}
          ref={chart}
          onOpenScript={openScript}
          drawingKey={drawingKey}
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
          account={account}
          quotes={quotes}
          onChangeProtection={onChangeProtection}
          onLoadOlder={loadOlder}
        >
          <ChartHeader symbol={displaySymbol} timeframe={TIMEFRAMES[interval].label} candle={showPrices ? latest : undefined}
            signal={prefs.signals ? quotes[symbol]?.bid?.direction ?? "waiting" : undefined}
            ask={prefs.source === "Ask" ? quotes[symbol]?.ask?.price ?? null : undefined} />
          {status && (
            <div className="chart-status" role="status">
              <span>{!history && <Spinner aria-hidden className="mr-2 inline" />}{status}</span>
            </div>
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
        onCancel={() => navigationRequestRef.current?.abort()}
      />}
    </div>
  );
}
