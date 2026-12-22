import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { addToast } from "@/src/components/ui/toast";
import { getChartDrawings } from "@/src/services/api/drawings/get-chart-drawings.api";
import { saveChartDrawings } from "@/src/services/api/drawings/save-chart-drawings.api";
import type { SavedChartDrawing } from "@/src/services/api/drawings/drawings.types";
import { chartRecordItems, useChartRecord, type ChartRecordApi } from "./useChartRecord";
import type { Timeframe } from "./types/chart";
import { validAnnotation } from "./utils/annotations";
import { markerTabs } from "./constants/chartMarkers";
import { DRAWING_POINTS, isAnnotationTool, isPositionTool } from "./constants/chartDrawings";
import type { ChartDrawing } from "./types/chartDrawings";

// Keep the current chart in this tab. The terminal mounts after session initialization.
export function useChartPreference(key: string, fallback: string) {
  const [value, setValue] = useState(() => {
    try {
      return sessionStorage.getItem(key) || fallback;
    } catch {
      return fallback;
    }
  });
  function change(next: string) {
    setValue(next);
    try {
      sessionStorage.setItem(key, next);
    } catch {
      // Chart navigation still works when browser storage is disabled.
    }
  }
  return [value, change] as const;
}

function validDrawing(drawing: ChartDrawing) {
  if (!drawing || !Number.isSafeInteger(drawing.id) || drawing.id < 0 || drawing.id >= Number.MAX_SAFE_INTEGER
    || !Object.hasOwn(DRAWING_POINTS, drawing.tool) || drawing.tool === "Measure") return false;
  if (isAnnotationTool(drawing.tool) && !validAnnotation(drawing)) return false;
  if (drawing.marker !== undefined && (drawing.tool !== "Icon" || typeof drawing.text !== "string"
    || !markerTabs.includes(drawing.marker))) return false;
  const position = isPositionTool(drawing.tool);
  const count = position ? 3 : DRAWING_POINTS[drawing.tool];
  if (!Array.isArray(drawing.points) || drawing.points.length < count
    || !drawing.points.every(p => p && [p.time, p.price, p.barOffset].every(Number.isFinite))) return false;
  if (position) {
    const inputs = drawing.position;
    if (!inputs || drawing.points.length !== 3 || !Number.isInteger(inputs.precision)
      || inputs.precision < 0 || inputs.precision > 100 || !Number.isInteger(inputs.quantityPrecision)
      || inputs.quantityPrecision < 0 || inputs.quantityPrecision > 4
      || !Number.isFinite(inputs.balance) || !Number.isFinite(inputs.risk)) return false;
  }
  return !drawing.pattern || (Array.isArray(drawing.pattern) && drawing.pattern.every(bar =>
    bar && [bar.time, bar.open, bar.high, bar.low, bar.close].every(Number.isFinite)));
}

function readDrawings(key: string) {
  const drawings: ChartDrawing[] = [];
  const ids = new Set<number>();
  let selectedId: number | null = null;
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? "null");
    if (Array.isArray(saved?.drawings)) {
      for (const drawing of saved.drawings) {
        if (!validDrawing(drawing) || ids.has(drawing.id)) continue;
        drawings.push(drawing);
        ids.add(drawing.id);
      }
      if (ids.has(saved.selectedId)) selectedId = saved.selectedId;
    }
  } catch {
    // An unreadable chart should not prevent the terminal from opening.
  }
  return { drawings, selectedId };
}

function savedDrawing(drawing: ChartDrawing): SavedChartDrawing {
  const saved = { ...drawing };
  delete saved.selected;
  delete saved.activeAnchor;
  delete saved.editingText;
  return saved;
}

// ChartSession remounts for each account, symbol and timeframe.
export function useChartDrawings(key: string, accountId: string | undefined, symbolId: string | undefined, timeframe: Timeframe) {
  const [initial] = useState(() => readDrawings(key));
  const scope = accountId && symbolId ? JSON.stringify(["drawings", accountId, symbolId, timeframe]) : undefined;
  const api = useMemo<ChartRecordApi<ChartDrawing>>(() => ({
    load: async (signal) => chartRecordItems(await getChartDrawings(accountId!, symbolId!, timeframe, signal), "drawings"),
    save: (drawings, revision) => saveChartDrawings(accountId!, symbolId!, timeframe, {
      revision,
      schema_version: 1,
      drawings: drawings.filter((drawing) => drawing.tool !== "Measure").map(savedDrawing),
    }),
  }), [accountId, symbolId, timeframe]);
  const { items: drawings, setItems: setDrawings, ready, error, retry } = useChartRecord(scope, api, initial.drawings);
  const [selectedId, setSelectedId] = useState(initial.selectedId);
  const nextDrawingId = useRef(0);

  useLayoutEffect(() => {
    for (const { id } of drawings) nextDrawingId.current = Math.max(nextDrawingId.current, id + 1);
  }, [drawings]);

  const warned = useRef(false);
  useEffect(() => {
    if (scope) return;
    try {
      if (drawings.length) localStorage.setItem(key, JSON.stringify({ drawings, selectedId }));
      else localStorage.removeItem(key);
      warned.current = false;
    } catch {
      if (!warned.current) addToast({ title: "Could not save chart drawings in this browser.", type: "error" });
      warned.current = true;
    }
  }, [key, scope, drawings, selectedId]);

  return { drawings, setDrawings, selectedId, setSelectedId, nextDrawingId, ready, error, retry };
}
