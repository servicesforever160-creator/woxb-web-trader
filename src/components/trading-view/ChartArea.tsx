
import { Button } from "@/src/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/src/components/ui/select";
import "./ChartArea.css";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Candle, MarketTick } from "@/src/types/market";
import type { Trade, TradeProtectionLevel } from "@/src/services/api/trade/trade.types";
import type { Theme } from "@/src/terminal/hooks/useTheme";
import { fetchMarketHistory } from "@/src/terminal/utils/fetchMarketHistory";
import ChartControls from "./components/ChartControls";
import ChartFooter from "./components/ChartFooter";
import ChartHeader from "./components/ChartHeader";
import TradingChart from "./components/TradingChart";
import { DEFAULT_CHART_SETTINGS, TIMEFRAMES } from "./constants/chart";
import type { ChartHistory, ChartSettings, LiveCandle, Timeframe } from "./types/chart";
import type { ChartNavigation } from "./utils/chartNavigation";
import { applyMarketTick, mergeLiveCandles } from "./utils/liveCandles";

type ChartAreaProps = {
  symbol: string;
  displaySymbol: string;
  theme: Theme;
  positions: ReadonlyMap<string, Trade>;
  onChangeProtection: (id: string, level: TradeProtectionLevel, price: number) => Promise<void>;
  subscribeToTicks: (listener: (tick: MarketTick) => void) => () => void;
};

export default function ChartArea({
  symbol,
  displaySymbol,
  theme,
  positions,
  onChangeProtection,
  subscribeToTicks,
}: ChartAreaProps) {
  const [interval, setInterval] = useState<Timeframe>("5min");
  const [settings, setSettings] = useState(DEFAULT_CHART_SETTINGS);

  return (
    <ChartSession
      key={`${symbol}:${interval}`}
      symbol={symbol}
      displaySymbol={displaySymbol}
      theme={theme}
      positions={positions}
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
  symbol,
  displaySymbol,
  theme,
  positions,
  onChangeProtection,
  interval,
  onIntervalChange,
  settings,
  onSettingsChange,
  subscribeToTicks,
}: ChartAreaProps & {
  interval: Timeframe;
  onIntervalChange: (interval: Timeframe) => void;
  settings: ChartSettings;
  onSettingsChange: (settings: ChartSettings) => void;
}) {
  const [history, setHistory] = useState<ChartHistory>();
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

  const status = !history
    ? "Loading market history…"
    : "error" in history
      ? history.error
      : candles.length === 0
        ? "No market history available."
        : null;

  return (
    <div className="chart-container">
      <ChartHeader
        symbol={displaySymbol}
        candle={latest}
        controls={<ChartControls settings={settings} onChange={onSettingsChange} />}
        timeframe={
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
        }
      />

      <div className="chart-body">
        <TradingChart
          symbol={symbol}
          theme={theme}
          candles={candles}
          settings={settings}
          onSettingsChange={onSettingsChange}
          navigation={navigation}
          positions={positions}
          onChangeProtection={onChangeProtection}
          onLoadOlder={loadOlder}
        >
          {status && (
            <div className="chart-status" role="status">
              {status}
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
      <ChartFooter
        latest={latest ? Date.parse(latest.date) : undefined}
        loading={loadingRange}
        message={navigationMessage}
        onNavigate={navigate}
        onCancel={() => navigationRequestRef.current?.abort()}
      />
    </div>
  );
}
