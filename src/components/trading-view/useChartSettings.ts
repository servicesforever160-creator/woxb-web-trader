import { useEffect, useRef, useState } from "react";
import { isViewMode } from "@/src/services/api/core/client";
import { getChartSettings } from "@/src/services/api/chart-settings/get-chart-settings.api";
import { saveChartSettings } from "@/src/services/api/chart-settings/save-chart-settings.api";
import type { ChartSettingsRecord, ChartViewport } from "@/src/services/api/chart-settings/chart-settings.types";
import { CHART_TYPES, DEFAULT_CHART_SETTINGS, TIMEFRAMES } from "./constants/chart";
import { readPriceScale, writePriceScale } from "./utils/chartSettings";
import { readScaleOptions } from "./utils/priceScale";

type ChartPreferences = Omit<ChartSettingsRecord, "viewport">;
const saves = new Map<string, Promise<void>>();

function initialPreferences(scope: string, priceSource: ChartPreferences["priceSource"], countdown: boolean): ChartPreferences {
  let interval = "5min";
  let scale = "{}";
  try {
    const storedInterval = sessionStorage.getItem(`woxb.chart.interval:${scope}`);
    if (storedInterval && Object.hasOwn(TIMEFRAMES, storedInterval)) interval = storedInterval;
    scale = sessionStorage.getItem(`woxb.priceScale:woxb.chart.drawings.v1:${scope}`) ?? "{}";
  } catch {
    // Browser storage can be unavailable.
  }

  const options = readScaleOptions(scale);
  if (priceSource === "ask") options.askLine = true;

  return {
    schemaVersion: 1,
    interval,
    chartType: DEFAULT_CHART_SETTINGS.type,
    selectedRange: null,
    showRangeToolbar: false,
    showOhlc: true,
    priceSource,
    priceScale: writePriceScale(options, countdown),
  };
}

// The owning component is keyed by account and instrument.
export function useChartSettings(
  legacyScope: string,
  accountId: string | undefined,
  symbolId: string | undefined,
  priceSource: ChartPreferences["priceSource"],
  countdown: boolean,
) {
  const [preferences, setPreferences] = useState(() => initialPreferences(legacyScope, priceSource, countdown));
  const [enabled] = useState(() => !!accountId && !!symbolId && !isViewMode());
  const [loaded, setLoaded] = useState<{ viewport?: ChartViewport; interval?: string; error?: string }>();
  const [saveError, setSaveError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const current = useRef(preferences);
  const viewport = useRef<ChartViewport | undefined>(undefined);
  const dirty = useRef(false);
  const flushRef = useRef<() => void>(() => {});
  const scheduleRef = useRef<() => void>(() => {});

  useEffect(() => {
    if (!enabled || !accountId || !symbolId) return;

    const scope = JSON.stringify([accountId, symbolId]);
    const controller = new AbortController();
    let canSave = false;
    let saveSequence = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;

    async function load(account: string, symbol: string) {
      await saves.get(scope);
      if (controller.signal.aborted) return;
      const result = await getChartSettings(account, symbol, controller.signal);
      if (controller.signal.aborted) return;

      if (result.success && result.data) {
        const { viewport: restored, ...saved } = result.data;
        const supported = Object.hasOwn(TIMEFRAMES, saved.interval) && Object.hasOwn(CHART_TYPES, saved.chartType);
        current.current = {
          ...saved,
          interval: Object.hasOwn(TIMEFRAMES, saved.interval) ? saved.interval : current.current.interval,
          chartType: Object.hasOwn(CHART_TYPES, saved.chartType) ? saved.chartType : DEFAULT_CHART_SETTINGS.type,
        };
        viewport.current = supported ? restored : undefined;
        dirty.current = false;
        setPreferences(current.current);
        setLoaded({ viewport: viewport.current, interval: saved.interval });
        canSave = true;
      } else if (result.success) {
        canSave = true;
        setLoaded({});
        if (dirty.current) scheduleRef.current();
      } else {
        setLoaded({ error: result.message });
      }
    }

    function flush() {
      clearTimeout(timer);
      if (!canSave || !accountId || !symbolId || !dirty.current || !viewport.current) return;

      const record = {
        ...current.current,
        priceScale: { ...current.current.priceScale, autoFit: viewport.current.price === null },
        viewport: viewport.current,
      };
      const previous = saves.get(scope);
      const sequence = ++saveSequence;
      dirty.current = false;
      const task = (async () => {
        if (previous) await previous;
        const result = await saveChartSettings(accountId, symbolId, record);
        if (controller.signal.aborted || sequence !== saveSequence) return;
        if (result.success) {
          setSaveError("");
        } else {
          dirty.current = true;
          setSaveError(result.message);
        }
      })().finally(() => {
        if (saves.get(scope) === task) saves.delete(scope);
      });
      saves.set(scope, task);
    }

    function onVisibilityChange() {
      if (document.visibilityState === "hidden") flush();
    }

    flushRef.current = flush;
    scheduleRef.current = () => {
      clearTimeout(timer);
      timer = setTimeout(flush, 350);
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("online", flush);
    void load(accountId, symbolId);

    return () => {
      flush();
      controller.abort();
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("online", flush);
    };
  }, [accountId, symbolId, attempt, enabled]);

  function update(patch: Partial<ChartPreferences> | ((value: ChartPreferences) => Partial<ChartPreferences>)) {
    const next = { ...current.current, ...(typeof patch === "function" ? patch(current.current) : patch) };
    if (JSON.stringify(next) === JSON.stringify(current.current)) return;
    if (next.interval !== current.current.interval) {
      viewport.current = undefined;
      setLoaded(value => value && { error: value.error });
      try {
        sessionStorage.setItem(`woxb.chart.interval:${legacyScope}`, next.interval);
      } catch {
        // The interval is still available to the current chart.
      }
    }
    if (!enabled && next.priceScale !== current.current.priceScale) {
      try {
        sessionStorage.setItem(`woxb.priceScale:woxb.chart.drawings.v1:${legacyScope}`, JSON.stringify(readPriceScale(next.priceScale)));
      } catch {
        // The scale options are still available to the current chart.
      }
    }
    current.current = next;
    dirty.current = true;
    setPreferences(next);
    scheduleRef.current();
  }

  function captureViewport(interval: string, next: ChartViewport, interacted: boolean) {
    if (interval !== current.current.interval || JSON.stringify(next) === JSON.stringify(viewport.current)) return;

    viewport.current = next;
    dirty.current ||= interacted;
    if (dirty.current) scheduleRef.current();
  }

  return {
    preferences,
    initialViewport: loaded?.interval === preferences.interval ? loaded?.viewport : undefined,
    loading: enabled && !loaded,
    loadError: loaded?.error,
    saveError,
    update,
    captureViewport,
    retryLoad: () => {
      setLoaded(undefined);
      setAttempt(value => value + 1);
    },
    retrySave: () => flushRef.current(),
  };
}
