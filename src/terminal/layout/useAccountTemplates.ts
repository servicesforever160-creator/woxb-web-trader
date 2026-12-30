import { useInitialData } from "@/src/terminal/initialData";
import { useEffect, useState } from "react";
import { createTemplate } from "@/src/services/api/templates/create-template.api";
import { deleteTemplate } from "@/src/services/api/templates/delete-template.api";
import { getTemplates } from "@/src/services/api/templates/get-templates.api";
import { updateTemplate } from "@/src/services/api/templates/update-template.api";
import type { ChartTemplate as ApiTemplate, CreateTemplatePayload } from "@/src/services/api/templates/templates.types";
import { isViewMode } from "@/src/services/api/core/client";
import { CHART_TYPES, TIMEFRAMES } from "@/src/components/trading-view/constants/chart";
import { savedDrawing, validDrawing } from "@/src/components/trading-view/useChartStorage";
import { readThemePreference } from "@/src/lib/theme";
import { readPreferences } from "../settings/preferences";
import { isLayout } from "./workspaceLayouts";
import type { ChartTemplate, TemplateControls } from "./ChartTemplates";

type Snapshot = Pick<ChartTemplate, "name" | "chart" | "drawings" | "indicators">;
type Details = Pick<ChartTemplate, "layout" | "theme" | "display" | "expanded" | "view">;
export type AccountTemplate = Snapshot & {
  id: string;
  viewport: ApiTemplate["settings"]["viewport"];
  details?: Details;
};

export function validSnapshot(item: Snapshot, viewport?: ApiTemplate["settings"]["viewport"]) {
  const scale = item.chart?.priceScale;
  return typeof item.name === "string" && item.name.trim() && item.chart?.schemaVersion === 1
    && Object.hasOwn(TIMEFRAMES, item.chart.interval) && Object.hasOwn(CHART_TYPES, item.chart.chartType)
    && scale?.labels && scale.lines && scale.timeAxis && scale.marginsPercent
    && (!viewport || (viewport.time && [viewport.time.from, viewport.time.to, viewport.time.anchorBarTime]
      .every(t => typeof t === "string" && Number.isFinite(Date.parse(t)))
      && [viewport.time.fromBarOffset, viewport.time.toBarOffset].every(Number.isFinite)
      && (viewport.price === null || (Number.isFinite(viewport.price?.min) && Number.isFinite(viewport.price?.max)))))
    && Array.isArray(item.drawings) && item.drawings.every(validDrawing)
    && Array.isArray(item.indicators) && item.indicators.every(i => i?.kind === "builtin"
      ? typeof i.indicator_id === "string"
      : i?.kind === "custom" && typeof i.source === "string" && typeof i.custom_indicator_id === "string");
}

// The template endpoint stores chart data. Keep terminal-only preferences on this device.
const detailsKey = (id: string) => "woxb.chart.templateDetails.v1:" + id;

function readAccountTemplate(record: ApiTemplate, scope: string): AccountTemplate | null {
  if (!record?.settings?.viewport || typeof record.id !== "string" || !record.id) throw new Error("Invalid template response.");
  const { id, name, drawings, indicators, settings } = record;
  const { viewport, ...chart } = settings;
  const item: AccountTemplate = { id, name, drawings, indicators, chart: chart as Snapshot["chart"], viewport };
  try {
    const local = JSON.parse(localStorage.getItem(detailsKey(id)) ?? "null");
    if (local?.scope && local.scope !== scope) return null;
    if (local?.updated === record.updated_at && local?.view && isLayout(local.layout) && readThemePreference(local.theme)) {
      item.details = { layout: local.layout, theme: local.theme, display: readPreferences(JSON.stringify(local.display)),
        expanded: local.expanded === true, view: local.view };
    }
  } catch {
    // Templates from other devices still work without local layout details.
  }
  if (!validSnapshot(item, viewport)) throw new Error("The saved chart template is invalid.");
  return item;
}

function payloadFor({ name, chart, drawings, indicators, view }: ChartTemplate): CreateTemplatePayload {
  const { viewport } = view;
  if (!viewport) throw new Error("Wait for the chart to load before saving a template.");
  if (!validSnapshot({ name, chart, drawings, indicators }, viewport)) throw new Error("Check the chart settings and drawings before saving.");
  const settings = { ...chart, viewport, priceScale: { ...chart.priceScale, autoFit: viewport.price === null } };
  return { name, settings, drawings: drawings.map(savedDrawing), indicators };
}

// A menu can close during a write. A reopened menu must read after that write finishes.
const writes = new Map<string, Promise<void>>();

export function useAccountTemplates({ accountId, storageKey, viewOnly }: TemplateControls) {
  const initialTemplates = useInitialData("templates");
  const [items, setItems] = useState<AccountTemplate[]>();
  const [loadError, setLoadError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const [warning, setWarning] = useState("");
  useEffect(() => {
    if (!accountId || viewOnly) return;
    const controller = new AbortController();
    const { signal } = controller;
    const pending = writes.get(accountId);
    async function load() {
      // Even if a previous save failed, fetch the last confirmed list.
      if (pending) await Promise.allSettled([pending]);
      if (signal.aborted) return;
      const result = await (initialTemplates() ?? getTemplates(signal));
      if (signal.aborted) return;
      if (!result.success) throw new Error(result.message);
      if (!Array.isArray(result.data)) throw new Error("Invalid template list.");
      const list: AccountTemplate[] = [];
      let invalid = false;
      for (const record of result.data) {
        try {
          const item = readAccountTemplate(record, storageKey);
          if (item) list.push(item);
        } catch { invalid = true; }
      }
      setItems(list);
      setWarning(invalid ? "Some invalid templates could not be loaded." : "");
    }
    void load().catch(error => {
      if (!signal.aborted) setLoadError(error.message);
    });
    return () => controller.abort();
  }, [viewOnly, accountId, storageKey, attempt, initialTemplates]);

  async function persist(template: ChartTemplate | null, id?: string) {
    if (!accountId || !items || isViewMode() || writes.has(accountId)) throw new Error("Templates are busy. Try again.");
    async function write() {
      if (!template) {
        if (!id) throw new Error("Missing template ID.");
        const result = await deleteTemplate(id);
        if (!result.success) throw new Error(result.message);
        setItems(current => current?.filter(item => item.id !== id));
        try { localStorage.removeItem(detailsKey(id)); } catch { /* The server list is authoritative. */ }
        return;
      }
      const payload = payloadFor(template);
      const result = id ? await updateTemplate(id, payload) : await createTemplate(payload);
      if (!result.success) throw new Error(result.message);
      const item = readAccountTemplate(result.data, storageKey);
      if (!item || (id && item.id !== id)) throw new Error("Could not verify the saved template.");
      const { layout, theme, expanded, display, view } = template;
      item.details = { layout, theme, expanded, display, view: { ...view, viewport: undefined } };
      try {
        localStorage.setItem(detailsKey(item.id), JSON.stringify({
          scope: storageKey, updated: result.data.updated_at, ...item.details,
        }));
      } catch {
        setWarning("Chart saved to your account. This browser could not save the layout.");
      }
      setItems(current => [item, ...(current ?? []).filter(other => other.id !== item.id)]);
    }

    setSaving(true);
    const task = write();
    writes.set(accountId, task);
    try { await task; }
    finally {
      writes.delete(accountId);
      setSaving(false);
    }
  }

  return {
    items: items ?? [], saving, persist, warning, loadError, loading: !!accountId && !viewOnly && !items && !loadError,
    retry: () => { setLoadError(""); setAttempt(current => current + 1); },
  };
}
