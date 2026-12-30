import { getInitialDrawings } from "@/src/services/api/chart.server";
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
export function useChartPreference(key: string, fallback: string, restored?: string) {
  const [value, setValue] = useState(() => {
    if (restored !== undefined) return restored;
    try {
      return sessionStorage.getItem(key) || fallback;
    } catch {
      return fallback;
    }
  });
  useEffect(() => {
    if (restored === undefined) return;
    try { sessionStorage.setItem(key, restored); } catch { /* Use the in-memory preference. */ }
  }, [key, restored]);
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

export function validDrawing(drawing: ChartDrawing) {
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

export function savedDrawing(drawing: ChartDrawing): SavedChartDrawing {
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
    load: async (signal) => {
      const data = await getInitialDrawings(accountId!, symbolId!, timeframe);
      const result = data ? { success: true as const, message: "", data } : await getChartDrawings(accountId!, symbolId!, timeframe, signal);
      return chartRecordItems(result, "drawings");
    },
    save: (drawings, revision) => saveChartDrawings(accountId!, symbolId!, timeframe, {
      revision,
      schema_version: 1,
      drawings: drawings.filter((drawing) => drawing.tool !== "Measure").map(savedDrawing),
    }),
  }), [accountId, symbolId, timeframe]);
  const { items: drawings, setItems: setDrawings, ready, error, retry } = useChartRecord(scope, api, initial.drawings);
  const [selectedId, setSelectedId] = useState(initial.selectedId);
  const nextDrawingId = useRef(0);
  const moves = useRef<{ undo: ChartDrawing[]; redo: ChartDrawing[] }>({ undo: [], redo: [] });

  useLayoutEffect(() => {
    // A reload after a save conflict can replace drawings with the same IDs.
    moves.current = { undo: [], redo: [] };
  }, [scope, ready]);

  // One history entry per completed drag, ignoring clicks and snapped-back handles.
  function recordMove(before: ChartDrawing, after: ChartDrawing) {
    if (before === after) return;
    const moved = before.screenAnchor?.x !== after.screenAnchor?.x || before.screenAnchor?.y !== after.screenAnchor?.y
      || before.style?.markerSize !== after.style?.markerSize || before.points.some((point, i) => {
        const next = after.points[i];
        return point.time !== next.time || point.price !== next.price || point.barOffset !== next.barOffset;
      });
    if (!moved) return;
    moves.current = { undo: [...moves.current.undo.slice(-29), before], redo: [] };
  }

  function restoreMove(action: "undo" | "redo") {
    const stack = moves.current[action];
    while (stack.length) {
      const saved = stack.pop()!;
      const drawing = drawings.find(item => item.id === saved.id && item.tool === saved.tool);
      if (!drawing || drawing.locked) continue;
      moves.current[action === "undo" ? "redo" : "undo"].push(drawing);
      // Restore only the move. Keep subsequent text, colour and risk edits intact.
      setDrawings(current => current.map(item => {
        if (item.id !== saved.id || item.locked) return item;
        const next = { ...item, points: saved.points, screenAnchor: saved.screenAnchor };
        if (item.marker) next.style = { ...item.style, markerSize: saved.style?.markerSize };
        if (item.position) {
          next.positionEntryTime = saved.positionEntryTime;
          next.positionExit = saved.positionExit;
        }
        return next;
      }));
      return true;
    }
    return false;
  }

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

  function replaceDrawings(next: ChartDrawing[]) {
    moves.current = { undo: [], redo: [] };
    setSelectedId(null);
    setDrawings(next);
  }

  return { drawings, setDrawings, replaceDrawings, selectedId, setSelectedId, nextDrawingId, recordMove, restoreMove, ready, error, retry };
}
