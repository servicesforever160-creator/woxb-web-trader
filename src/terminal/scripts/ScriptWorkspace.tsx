import { getInitialAppliedIndicators } from "@/src/services/api/chart.server";
import { useInitialData } from "@/src/terminal/initialData";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createCustomIndicator } from "@/src/services/api/custom-indicators/create-custom-indicator.api";
import { deleteCustomIndicator } from "@/src/services/api/custom-indicators/delete-custom-indicator.api";
import { getCustomIndicators } from "@/src/services/api/custom-indicators/get-custom-indicators.api";
import { updateCustomIndicator } from "@/src/services/api/custom-indicators/update-custom-indicator.api";
import { getAppliedIndicators } from "@/src/services/api/indicators/get-applied-indicators.api";
import { saveAppliedIndicators } from "@/src/services/api/indicators/save-applied-indicators.api";
import type { ChartIndicator, CustomChartIndicator } from "@/src/services/api/indicators/indicators.types";
import { chartRecordItems, useChartRecord, type ChartRecordApi } from "@/src/components/trading-view/useChartRecord";
import { compileIndicator, indieStarter, scriptLanguage, starter, type ScriptLanguage } from "./compileIndicator";
import { fileLanguage, isIndicator, mergeScripts, savedScript, type Library, type Script, type Snapshot } from "./scriptLibrary";

export type AppliedIndicator = Snapshot & { definition: ReturnType<typeof compileIndicator> };

function newFile(code = starter, name = ""): Script {
  return { id: crypto.getRandomValues(new Uint32Array(4)).join("-"), name, code, language: scriptLanguage(code) };
}

function load(key: string): Library {
  try {
    const data = JSON.parse(localStorage.getItem(key) ?? "null");
    const valid = (s: Script) => s && typeof s.id === "string" && typeof s.code === "string";
    if (Array.isArray(data?.files) && Array.isArray(data.charts)) {
      const files: Script[] = data.files.filter((f: Script) => valid(f) && typeof f.name === "string"
        && (f.remoteId === undefined || typeof f.remoteId === "string")
        && (f.saved === undefined || typeof f.saved === "string"));
      const charts = data.charts.filter((s: Snapshot) => files.some((f: Script) => f.id === s?.id)
        && typeof s.code === "string" && typeof s.symbol === "string");
      const first = files[0];
      // Upgrade only an untouched starter from the old editor, never a user's draft.
      if (first && !first.language && !first.name && !first.remoteId && first.saved === undefined
        && first.code === indieStarter && !charts.some((s: Snapshot) => s.id === first.id)) {
        files[0] = { ...first, code: starter, language: "pine" };
      }
      if (files.length) return { files, charts };
    }
  } catch {
    // The editor also works when local storage is unavailable.
  }
  return { files: [newFile()], charts: [] };
}

function useLibrary(accountId: string | undefined, symbolId: string | undefined, symbol: string, showPanel: () => void) {
  const key = "woxb.indicators.v1:" + (accountId ?? "guest");
  const initialIndicators = useInitialData("indicators");
  const [library, setLibrary] = useState(() => load(key));
  // Session-only toolbar locks shared by the chart, indicator picker and script editor.
  const [chartLocks, setChartLocks] = useState({ drawings: false, indicators: false });
  const { files, charts } = library;
  const latest = useRef(library);
  const [loading, setLoading] = useState(Boolean(accountId));
  const [loadError, setLoadError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState<"save" | "delete" | null>(null);
  const pending = useRef(false);
  const favoriteKey = key + ":favorites";
  const [favorites, setFavorites] = useState<string[]>(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(favoriteKey) ?? "[]");
      return Array.isArray(saved) ? saved.filter(id => typeof id === "string") : [];
    } catch { return []; }
  });
  function toggleFavorite(id: string) {
    const next = favorites.includes(id) ? favorites.filter(item => item !== id) : [...favorites, id];
    setFavorites(next);
    try {
      localStorage.setItem(favoriteKey, JSON.stringify(next));
    } catch {
      // The current session can still use favorites when storage is disabled.
    }
  }
  const [storageError, setStorageError] = useState(false);
  const current = files[0];
  const scope = accountId && symbolId ? JSON.stringify(["indicators", accountId, symbolId]) : undefined;
  const indicatorApi = useMemo<ChartRecordApi<ChartIndicator>>(() => ({
    load: async (signal) => {
      const data = await getInitialAppliedIndicators(accountId!, symbolId!);
      const result = data ? { success: true as const, message: "", data } : await getAppliedIndicators(accountId!, symbolId!, signal);
      return chartRecordItems(result, "indicators");
    },
    save: (indicators, revision) => saveAppliedIndicators(accountId!, symbolId!, {
      revision, schema_version: 1, indicators,
    }),
  }), [accountId, symbolId]);
  const legacyIndicators = useMemo<ChartIndicator[]>(() => charts
    .filter((item) => item.symbol === symbol)
    .map((item) => ({
      kind: "custom",
      custom_indicator_id: item.id,
      hidden: item.hidden === true,
      source_language: scriptLanguage(item.code),
      source: item.code,
    })), [charts, symbol]);
  const chartIndicators = useChartRecord(scope, indicatorApi, legacyIndicators);
  const indicatorItems = scope ? chartIndicators.items : legacyIndicators;
  const hasCustomIndicators = indicatorItems.some((item) => item.kind === "custom");
  const applied = useMemo(() => indicatorItems.flatMap<AppliedIndicator>(item => {
    if (item.kind !== "custom") return [];
    try {
      const file = files.find(({ id, remoteId }) => id === item.custom_indicator_id || remoteId === item.custom_indicator_id);
      return [{
        id: file?.id ?? item.custom_indicator_id,
        symbol,
        code: item.source,
        hidden: item.hidden,
        definition: compileIndicator(item.source, item.source_language),
      }];
    } catch {
      // An invalid stored plot should never block the rest of the terminal.
      return [];
    }
  }), [files, indicatorItems, symbol]);
  // Keep the removable placeholder for saved Pine scripts outside the supported subset.
  const pineIndicators = indicatorItems.filter((item): item is CustomChartIndicator & { source_language: "pine" } =>
    item.kind === "custom" && item.source_language === "pine" && !applied.some(plot => isAppliedScript(item, plot.id)),
  );

  const commit = useCallback((update: (previous: Library) => Library) => {
    const next = update(latest.current);
    latest.current = next;
    setLibrary(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
      setStorageError(false);
    } catch {
      setStorageError(true);
    }
  }, [key]);

  useEffect(() => {
    if (!accountId) return;
    const controller = new AbortController();
    async function refresh() {
      const result = await (initialIndicators() ?? getCustomIndicators(controller.signal));
      if (controller.signal.aborted) return;
      if (!result.success) setLoadError(result.message);
      else if (!Array.isArray(result.data) || !result.data.every(isIndicator)) {
        setLoadError("Invalid custom indicator list.");
      } else {
        commit(previous => mergeScripts(previous, result.data, newFile));
      }
      setLoading(false);
    }
    void refresh();
    return () => controller.abort();
  }, [accountId, attempt, commit, initialIndicators]);

  function retry() {
    setLoadError("");
    setLoading(true);
    setAttempt(value => value + 1);
  }

  function updateFile(id: string, change: (file: Script) => Script) {
    commit(previous => ({
      ...previous, files: previous.files.map(file => file.id === id ? change(file) : file),
    }));
  }

  async function mutate(action: "save" | "delete", operation: () => Promise<void>) {
    if (pending.current || loading || loadError) throw new Error("Wait for My scripts to load.");
    pending.current = true;
    setBusy(action);
    try {
      await operation();
    } finally {
      pending.current = false;
      setBusy(null);
    }
  }

  function save(name: string) {
    return mutate("save", async () => {
      const { id, remoteId, code } = current;
      if (!accountId) {
        updateFile(id, file => ({ ...file, name, saved: code }));
        return;
      }
      if (!code.trim()) throw new Error("Enter some indicator code before saving.");
      if (code.length > 100_000) throw new Error("Indicator code must be 100,000 characters or fewer.");
      if (name.includes("\0") || code.includes("\0")) throw new Error("Remove null characters before saving.");
      const payload = { name: name.trim(), pine_script: code };
      const result = remoteId
        ? await updateCustomIndicator(remoteId, payload)
        : await createCustomIndicator(payload);
      if (!result.success) throw new Error(result.message);
      if (!isIndicator(result.data) || (remoteId && result.data.id !== remoteId)) {
        throw new Error("Could not verify the saved indicator.");
      }
      updateFile(id, file => savedScript(file, result.data, code));
    });
  }

  function deleteFile() {
    return mutate("delete", async () => {
      if (chartLocks.indicators && indicatorItems.some(item => isAppliedScript(item, current.id))) {
        throw new Error("Unlock indicators before deleting an applied script.");
      }
      if (accountId && current.remoteId) {
        const result = await deleteCustomIndicator(current.remoteId);
        if (!result.success) throw new Error(result.message);
      }
      if (scope && chartIndicators.ready) remove(current.id);
      commit(previous => {
        const files = previous.files.filter(file => file.id !== current.id);
        return {
          files: files.length ? files : [newFile()],
          charts: previous.charts.filter(chart => chart.id !== current.id),
        };
      });
    });
  }

  function select(file: Script) {
    commit(previous => ({ ...previous, files: [file, ...previous.files.filter(f => f.id !== file.id)] }));
  }
  function switchLanguage(language: ScriptLanguage) {
    if (language === fileLanguage(current) || busy) return;
    const previous = files.find(file => fileLanguage(file) === language);
    select(previous ?? newFile(language === "pine" ? starter : indieStarter));
  }
  function open(id?: string) {
    const file = files.find(f => f.id === id);
    const snapshot = id && applied.find((item) => item.id === id);
    if (file) select(file);
    else if (snapshot) select({ id: snapshot.id, name: snapshot.definition.label, code: snapshot.code });
    else if (!id && (current.name || current.code !== starter)) select(newFile());
    showPanel();
  }
  function apply(id = current.id) {
    const file = files.find(item => item.id === id);
    if (!file) throw new Error("This script is no longer available.");
    if (loading && file.remoteId) throw new Error("Wait for My scripts to load.");
    if (!symbol) throw new Error("Select an instrument first.");
    if (chartLocks.indicators && indicatorItems.some(item => isAppliedScript(item, id))) {
      throw new Error("Unlock indicators before updating an applied script.");
    }
    if (scope && !chartIndicators.ready) throw new Error("Wait for applied indicators to load.");
    const language = fileLanguage(file);
    const definition = compileIndicator(file.code, language);
    if (scope) {
      const next: CustomChartIndicator = {
        kind: "custom",
        custom_indicator_id: file.remoteId ?? id,
        hidden: false,
        source_language: language,
        source: file.code,
      };
      chartIndicators.setItems((items) => [
        ...items.filter((item) => !isAppliedScript(item, id)),
        next,
      ]);
      return definition.label;
    }
    commit(previous => ({
      ...previous, charts: [...previous.charts.filter(s => s.id !== id || s.symbol !== symbol),
        { id, code: file.code, symbol, hidden: false }],
    }));
    return definition.label;
  }

  function isAppliedScript(item: ChartIndicator, id: string): item is CustomChartIndicator {
    return item.kind === "custom" && (item.custom_indicator_id === id
      || files.some((file) => file.id === id && file.remoteId === item.custom_indicator_id));
  }

  function remove(id?: string) {
    if (chartLocks.indicators) return;
    if (scope) {
      chartIndicators.setItems((items) => items.filter((item) =>
        item.kind !== "custom" || (id !== undefined && !isAppliedScript(item, id)),
      ));
      return;
    }
    commit(previous => ({
      ...previous, charts: previous.charts.filter(item => item.symbol !== symbol || (id && item.id !== id)),
    }));
  }

  function toggle(id: string) {
    if (scope) {
      chartIndicators.setItems((items) => items.map((item) =>
        isAppliedScript(item, id) ? { ...item, hidden: !item.hidden } : item,
      ));
      return;
    }
    commit(previous => ({
      ...previous, charts: previous.charts.map(s => s.symbol === symbol && s.id === id ? { ...s, hidden: !s.hidden } : s),
    }));
  }

  function restoreIndicators(items: ChartIndicator[]) {
    if (chartLocks.indicators || !chartIndicators.ready) return;
    chartIndicators.setItems(items);
    if (!scope) {
      commit(previous => ({
        ...previous,
        charts: [
          ...previous.charts.filter(item => item.symbol !== symbol),
          ...items.flatMap(item => item.kind === "custom"
            ? [{ id: item.custom_indicator_id, code: item.source, hidden: item.hidden, symbol }] : []),
        ],
      }));
    }
  }

  return {
    current, files, applied, open, symbol, apply, remove, storageError, select, favorites, toggleFavorite,
    restoreIndicators, activeIndicators: scope ? indicatorItems : [
      ...chartIndicators.items.filter(item => item.kind === "builtin"), ...legacyIndicators,
    ],
    save, deleteFile, busy, loading, loadError, retry, signedIn: Boolean(accountId),
    create: (code?: string, name?: string) => select(newFile(code, name)),
    language: fileLanguage(current), switchLanguage,
    edit: (code: string) => updateFile(current.id, file => ({ ...file, code, language: scriptLanguage(code, fileLanguage(file)) })),
    toggle, chartIndicators, pineIndicators, hasCustomIndicators, chartLocks, setChartLocks,
  };
}

const Scripts = createContext<ReturnType<typeof useLibrary> | null>(null);

export function useScripts() {
  const value = useContext(Scripts);
  if (!value) throw new Error("ScriptWorkspace is missing.");
  return value;
}

export function ScriptWorkspace({ children, accountId, symbolId, symbol, showPanel }: {
  children: ReactNode; accountId?: string; symbolId?: string; symbol: string; showPanel: () => void;
}) {
  const library = useLibrary(accountId, symbolId, symbol, showPanel);
  return <Scripts.Provider value={library}>{children}</Scripts.Provider>;
}
