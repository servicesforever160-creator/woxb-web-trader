import { useState } from "react";
import { Layers, RefreshCw, Save, Trash2 } from "lucide-react";
import { Button } from "@/src/components/ui/button";
import { Input } from "@/src/components/ui/input";
import { Label } from "@/src/components/ui/label";
import { addToast } from "@/src/components/ui/toast";
import { TIMEFRAMES } from "@/src/components/trading-view/constants/chart";
import type { Timeframe } from "@/src/components/trading-view/types/chart";
import type { ChartDrawing } from "@/src/components/trading-view/types/chartDrawings";
import { useAccountTemplates, validSnapshot, type AccountTemplate } from "./useAccountTemplates";
import type { ChartSettingsRecord, ChartViewport } from "@/src/services/api/chart-settings/chart-settings.types";
import type { ChartIndicator } from "@/src/services/api/indicators/indicators.types";
import { readThemePreference, type ThemePreference } from "@/src/lib/theme";
import { readPreferences, type Preferences } from "../settings/preferences";
import { isLayout, type WorkspaceLayout } from "./workspaceLayouts";

// Order mode and automatic trade protection must stay under the user's direct control.
export function displayPreferences(prefs: Omit<Preferences, "form" | "autoLevels">) {
  const { signals, hmr, alerts, positions, levels, alignment, calendar, High, Middle, Low, Lowest,
    alertSound, closeSound, source, offset } = prefs;
  return { signals, hmr, alerts, positions, levels, alignment, calendar, High, Middle, Low, Lowest,
    alertSound, closeSound, source, offset };
}

export type ChartView = {
  viewport?: ChartViewport;
  hidden: boolean;
  indicatorsHidden: boolean;
  marksHidden: boolean;
  pointer: string;
  values: string;
  magnet: boolean;
  magnetStrength: string;
  snapIndicators: string;
  keepDrawing: boolean;
};

export type ChartTemplate = {
  name: string;
  expanded: boolean;
  layout: WorkspaceLayout;
  theme: ThemePreference;
  display: ReturnType<typeof displayPreferences>;
  chart: Omit<ChartSettingsRecord, "viewport"> & { interval: Timeframe };
  view: ChartView;
  drawings: ChartDrawing[];
  indicators: ChartIndicator[];
};

export type TemplateControls = {
  accountId?: string;
  storageKey: string;
  symbol: string;
  capture: (name: string) => ChartTemplate;
  apply: (template: ChartTemplate) => void;
  unavailable: string;
  viewOnly: boolean;
  locked: boolean;
};

function parseTemplates(raw: string): ChartTemplate[] {
  const records = JSON.parse(raw);
  if (!Array.isArray(records)) throw new Error();
  return records.map((item: ChartTemplate) => {
    if (!item?.view || "id" in item || !isLayout(item.layout) || !readThemePreference(item.theme)
      || !validSnapshot(item, item.view.viewport)) throw new Error();
    return { ...item, display: displayPreferences(readPreferences(JSON.stringify(item.display))) };
  });
}

function restoreAccountTemplate(item: AccountTemplate, controls: TemplateControls): ChartTemplate {
  const { name, chart, drawings, indicators, viewport } = item;
  const details = item.details ?? controls.capture(name);
  const { expanded, theme, layout, display, view } = details;
  const countdown = chart.priceScale.labels.countdownToBarClose;
  return {
    name, chart, drawings, indicators, expanded, theme, view: { ...view, viewport },
    display: { ...displayPreferences(display), source: chart.priceSource === "ask" ? "Ask" : "Bid" },
    layout: { ...layout, chartDisplay: { grid: true, toolbar: true, ...layout.chartDisplay, countdown } },
  };
}

type TemplateRow = { key: string; item: ChartTemplate | AccountTemplate };
type Action = { key: string; type: "Apply" | "Update" | "Delete" };

export function ChartTemplates({ controls, close }: { controls: TemplateControls; close: () => void }) {
  const { accountId, storageKey, symbol, unavailable, locked } = controls;
  const account = useAccountTemplates(controls);
  const [local, setLocal] = useState(() => {
    try { return controls.viewOnly ? [] : parseTemplates(localStorage.getItem(storageKey) ?? "[]"); } catch { return null; }
  });
  const [name, setName] = useState("");
  const [action, setAction] = useState<Action>();
  const [error, setError] = useState("");
  const trimmed = name.trim();
  if (controls.viewOnly) return <p className="text-xs text-muted-foreground">Templates are unavailable in view mode.</p>;

  const rows: TemplateRow[] = [
    ...account.items.map(item => ({ key: "account:" + item.id, item })),
    ...(local ?? []).map(item => ({ key: "local:" + item.name, item })),
  ];
  const duplicate = rows.some(({ item }) => item.name.toLowerCase() === trimmed.toLowerCase());
  const disabled = !!unavailable || account.loading || !!account.loadError || account.saving || (!accountId && !local);
  const message = error || unavailable || account.warning || (!local && "Could not read templates in this browser.");

  function changeLocal(next: ChartTemplate[]) {
    const current = parseTemplates(localStorage.getItem(storageKey) ?? "[]");
    if (JSON.stringify(current) !== JSON.stringify(local)) {
      setLocal(current);
      setAction(undefined);
      throw new Error("Templates changed in another tab. Please try again.");
    }
    const serialized = JSON.stringify(next);
    const snapshot = parseTemplates(serialized);
    try { localStorage.setItem(storageKey, serialized); }
    catch { throw new Error("Could not save templates. Check browser storage and free space."); }
    setLocal(snapshot);
  }

  async function change(type: "Save" | "Update" | "Delete", item?: ChartTemplate | AccountTemplate) {
    setError("");
    try {
      if (type === "Delete" && item) {
        if ("id" in item) await account.persist(null, item.id);
        else changeLocal((local ?? []).filter(other => other !== item));
      } else {
        const snapshot = controls.capture(item?.name ?? trimmed);
        if (accountId) await account.persist(snapshot, item && "id" in item ? item.id : undefined);
        else changeLocal([snapshot, ...(local ?? [])]);
        if (type === "Update") addToast({ type: "success", title: `Updated ${snapshot.name}` });
      }
      setName("");
      setAction(undefined);
    } catch (reason) {
      setError(reason instanceof Error && reason.message ? reason.message : "Could not update templates.");
    }
  }

  return <div className="space-y-3 px-1 pb-1" aria-busy={account.saving}>
    <form onSubmit={event => {
      event.preventDefault();
      if (!trimmed || duplicate || disabled) return;
      void change("Save");
    }}>
      <Label inline htmlFor="template-name" className="block text-xs mb-1.5">Save current chart · {symbol}</Label>
      <div className="flex items-center gap-2">
        <Input embedded id="template-name" placeholder="Template name" maxLength={40} disabled={account.saving} value={name}
          className="h-9 w-0 flex-1 rounded-lg border border-border px-2 text-[13px] focus-visible:outline-primary"
          onChange={event => setName(event.target.value)} />
        <Button type="submit" className="px-3" disabled={!trimmed || duplicate || disabled}><Save />Save</Button>
      </div>
      {duplicate && <p role="alert" className="mt-1 text-xs text-destructive">Choose a different name.</p>}
    </form>
    <p className="text-xs leading-4 text-muted-foreground">
      {accountId ? "Chart settings, drawings and indicators sync to your account. Layout and theme stay in this browser."
        : `Layout, chart settings, drawings and indicators are saved for ${symbol} in this browser.`}
    </p>
    {account.loading && <p className="text-xs text-muted-foreground" role="status">Loading templates…</p>}
    {account.saving && <p className="text-xs text-muted-foreground" role="status">Updating templates…</p>}
    {account.loadError && <div className="flex items-center gap-2">
      <p className="text-xs text-destructive" role="alert">{account.loadError}</p>
      <Button type="button" size="sm" variant="outline" onClick={account.retry}>Retry</Button>
    </div>}
    {(message || locked) && <p role="alert" className="text-xs text-destructive">
      {message || "Unlock drawings and indicators to apply a template."}
    </p>}
    <div className="divide-y border-t">
      {!rows.length && !account.loading && !account.loadError && <p className="pt-3 text-center text-xs text-muted-foreground">No templates saved yet.</p>}
      {rows.map(({ key, item }) => <div key={key} className="py-2">
        <div className="flex items-center gap-1">
          {!("id" in item) && <Layers size={16} className="shrink-0 text-muted-foreground" />}
          <div className="min-w-0 flex-1">
            <div className="truncate text-[13px] font-medium" title={item.name}>{item.name}</div>
            <div className="text-[11px] text-muted-foreground">
              {accountId && !("id" in item) && "Local · "}
              {TIMEFRAMES[item.chart.interval].label} · {item.drawings.length} drawing{item.drawings.length === 1 ? "" : "s"} · {item.indicators.length} indicator{item.indicators.length === 1 ? "" : "s"}
            </div>
          </div>
          <Button variant="outline" size="sm" disabled={!!unavailable || locked || account.saving}
            aria-label={`Apply ${item.name}`} onClick={() => setAction({ key, type: "Apply" })}>Apply</Button>
          {"id" in item && <Button variant="ghost" size="icon-sm" disabled={disabled}
            title="Update with current chart" aria-label={`Update ${item.name}`}
            onClick={() => setAction({ key, type: "Update" })}><RefreshCw className="text-muted-foreground" /></Button>}
          <Button variant="ghost" size="icon-sm" disabled={account.saving} aria-label={`Delete ${item.name}`}
            onClick={() => setAction({ key, type: "Delete" })}><Trash2 className="text-muted-foreground" /></Button>
        </div>
        {action?.key === key && <div className="mt-2 space-y-2 rounded-lg bg-muted p-2">
          <p className="text-xs">{action.type === "Apply"
            ? "id" in item && !item.details
              ? `Original symbol unknown. Replace chart settings, indicators and ${TIMEFRAMES[item.chart.interval].label} drawings for ${symbol}?`
              : `Replace the layout, settings, indicators and ${TIMEFRAMES[item.chart.interval].label} drawings for ${symbol}?`
            : action.type === "Update" ? `Overwrite this template with the current ${symbol} chart?`
            : "id" in item ? "Delete this template from your account?" : "Delete this template from this browser?"}</p>
          <div className="flex justify-end gap-1">
            <Button size="sm" variant="ghost" disabled={account.saving} onClick={() => setAction(undefined)}>Cancel</Button>
            <Button size="sm" variant={action.type === "Delete" ? "destructive" : "default"}
              disabled={account.saving || (action.type === "Apply" && (!!unavailable || locked)) || (action.type === "Update" && disabled)}
              onClick={() => {
                if (action.type !== "Apply") void change(action.type, item);
                else {
                  controls.apply("id" in item ? restoreAccountTemplate(item, controls) : item);
                  close();
                }
              }}>{action.type}</Button>
          </div>
        </div>}
      </div>)}
    </div>
  </div>;
}
