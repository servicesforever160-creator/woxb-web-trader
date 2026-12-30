import { TabNav } from "@/src/components/ui/tabs";
import { Button } from "@/src/components/ui/button";
import { Input } from "@/src/components/ui/input";
import { Label } from "@/src/components/ui/label";
import { Switch } from "@/src/components/ui/switch";
import { ArrowLeft, ArrowUpRight, Bookmark, ChevronDown, Focus, Grid3X3, LayoutDashboard, PanelBottom, PencilRuler, Rows3, Save, Trash2, Timer, X } from "lucide-react";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/src/components/ui/popover";
import { useChartPreference } from "@/src/components/trading-view/useChartStorage";
import { useState } from "react";
import type { useSavedWorkspaceLayouts } from "./useSavedWorkspaceLayouts";
import { ChartTemplates, type TemplateControls } from "./ChartTemplates";
import type { ThemePreference } from "../hooks/useTheme";
import { defaultChartDisplay, presetLayout, presets, type WorkspaceLayout } from "./workspaceLayouts";

export function useWorkspace(initial: WorkspaceLayout, savedLayouts: ReturnType<typeof useSavedWorkspaceLayouts>) {
  const [density, setDensity] = useChartPreference("woxb.density", "regular", initial.density);
  const [dock, setDock] = useChartPreference("woxb.orderDock", "right", initial.dock);
  const [focus, setFocus] = useState(initial.focus);
  const [tabs, setTabs] = useState(initial.tabs);
  const [status, setStatus] = useState(initial.status);
  const [chartDisplay, setChartDisplay] = useState(initial.chartDisplay ?? defaultChartDisplay);
  return { density, setDensity, dock, setDock, focus, setFocus, tabs, setTabs, status, setStatus, chartDisplay, setChartDisplay, savedLayouts };
}

export type Workspace = ReturnType<typeof useWorkspace> & {
  accountId?: string;
  preference: ThemePreference;
  selectTheme: (theme: ThemePreference) => void;
  captureLayout: () => WorkspaceLayout;
  applyLayout: (layout: WorkspaceLayout) => void;
};

function SavedLayouts({ workspace, apply }: { workspace: Workspace; apply: Workspace["applyLayout"] }) {
  const { layouts, loadError, loading, saving, canWrite, retry, persist } = workspace.savedLayouts;
  const [name, setName] = useState("");
  const [deleting, setDeleting] = useState("");
  const [error, setError] = useState("");
  const trimmed = name.trim();
  const duplicate = layouts.some(item => item.name.toLowerCase() === trimmed.toLowerCase());

  async function update(name: string, layout?: WorkspaceLayout) {
    if (!canWrite) return;

    setError("");
    const message = await persist(name, layout);
    setError(message);
    if (message) return;

    setName("");
    setDeleting("");
  }

  return (
    <div className="space-y-3 px-1 pb-1">
      <form onSubmit={event => {
        event.preventDefault();
        if (!canWrite || !trimmed || duplicate) return;
        void update(trimmed, workspace.captureLayout());
      }}>
        <Label inline htmlFor="layout-name" className="block text-xs mb-1.5">Save current layout</Label>
        <div className="flex items-center gap-2">
          <Input embedded id="layout-name" className="h-9 w-0 flex-1 rounded-lg border border-border px-2 text-[13px] focus-visible:outline-primary"
            placeholder="Layout name" maxLength={40} value={name} onChange={e => setName(e.target.value)} />
          <Button type="submit" className="px-3" disabled={!canWrite || !trimmed || duplicate}><Save />Save</Button>
        </div>
        {duplicate && <p role="alert" className="mt-1 text-xs text-destructive">Choose a different name.</p>}
        {error && <p role="alert" className="mt-1 text-xs text-destructive">{error}</p>}
      </form>
      {loading && <p className="text-xs text-muted-foreground" role="status">Loading saved layouts…</p>}
      {saving && <p className="text-xs text-muted-foreground" role="status">Updating saved layouts…</p>}
      {loadError && (
        <div className="flex items-center gap-2">
          <p className="text-xs text-destructive" role="alert">{loadError}</p>
          <Button type="button" variant="outline" size="sm" onClick={retry}>Retry</Button>
        </div>
      )}
      <p className="text-xs leading-4 text-muted-foreground">
        {workspace.accountId
          ? "Layouts sync with your account. Panel sizes and visibility are stored in this browser."
          : "Layouts are saved in this browser."}
      </p>
      <div className="divide-y border-t">
        {layouts.map(({ name, layout }) => (
          <div className="flex items-center gap-1 py-1.5" key={name}>
            {deleting === name ? <>
              <span className="truncate flex-1 text-xs" title={name}>Delete {name}?</span>
              <Button variant="ghost" size="sm" onClick={() => setDeleting("")}>Cancel</Button>
              <Button variant="destructive" size="sm" disabled={!canWrite} onClick={() => void update(name)}>Delete</Button>
            </> : <>
              <Button variant="ghost" className="min-w-0 flex-1 justify-start text-[13px]" title={name}
                aria-label={`Load ${name}`} onClick={() => apply(layout)}>
                <span className="truncate">{name}</span><ArrowUpRight className="ml-auto text-muted-foreground" />
              </Button>
              <Button size="icon-sm" variant="ghost" disabled={!canWrite}
                aria-label={`Delete ${name}`} onClick={() => setDeleting(name)}>
                <Trash2 className="text-muted-foreground" />
              </Button>
            </>}
          </div>
        ))}
      </div>
    </div>
  );
}

export function WorkspaceMenu({ workspace: w, templates, saveShortcut = false, onApply }: {
  workspace: Workspace;
  templates: TemplateControls;
  saveShortcut?: boolean;
  onApply?: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState(false);
  const [tab, setTab] = useState<"templates" | "layouts">("templates");
  const label = w.focus ? "Workspace layout (Focus mode)"
    : w.density === "compact" ? "Workspace layout (Compact mode)" : "Workspace layout";
  const choices = [
    { name: "Focus mode", icon: Focus, on: w.focus, toggle: () => w.setFocus(!w.focus) },
    { name: "Compact mode", icon: Rows3, on: w.density === "compact",
      toggle: () => w.setDensity(w.density === "compact" ? "regular" : "compact") },
    { name: "Instrument tabs", icon: LayoutDashboard, on: w.tabs, toggle: () => w.setTabs(!w.tabs) },
    { name: "Status bar", icon: PanelBottom, on: w.status, toggle: () => w.setStatus(!w.status) },
  ];

  const chartChoices = [
    { key: "grid", name: "Grid lines", icon: Grid3X3 },
    { key: "toolbar", name: "Drawing toolbar", icon: PencilRuler },
    { key: "countdown", name: "Candle countdown", icon: Timer },
  ] as const;

  function apply(layout: WorkspaceLayout) {
    onApply?.();
    w.applyLayout(layout);
    setOpen(false);
  }

  return <Popover open={open} onOpenChange={next => {
    setOpen(next);
    if (next) { setSaved(saveShortcut); setTab("templates"); }
  }}>
    {saveShortcut ? (
      <PopoverTrigger render={<Button variant="ghost" size="sm" />} className="chart-save" aria-label="Save or load templates and layouts" title="Save or load templates and layouts">
        <Save /><span>Save</span><ChevronDown />
      </PopoverTrigger>
    ) : (
      <PopoverTrigger className="workspace-trigger" aria-label={label} title={label} data-active={w.focus}>
        <LayoutDashboard aria-hidden="true" />
        <span>Workspace</span>
      </PopoverTrigger>
    )}
    <PopoverContent align="end" sideOffset={6} className="workspace-menu p-0">
      <div className="workspace-scroll">
        <div className="mb-2 flex items-center gap-1 px-1">
          {saved && <Button variant="ghost" size="icon-sm" aria-label="Back to workspace" onClick={() => setSaved(false)}><ArrowLeft /></Button>}
          <PopoverTitle className="woxb-panel-title mr-auto">{saved ? "Templates & layouts" : "Workspace"}</PopoverTitle>
          {saved
            ? <Button variant="ghost" size="icon-sm" aria-label="Close workspace" onClick={() => setOpen(false)}><X /></Button>
            : <Button variant="ghost" size="sm" className="text-xs text-muted-foreground" onClick={() => { setTab("layouts"); setSaved(true); }}><Bookmark />Saved layouts</Button>}
        </div>
        {saved ? <>
          <TabNav label="Saved configurations" className="mb-3 mx-1" value={tab} onChange={setTab}
            tabs={[{ value: "templates", label: "Templates" }, { value: "layouts", label: "Layouts" }]} />
          {tab === "templates"
            ? <ChartTemplates controls={templates} close={() => setOpen(false)} />
            : <SavedLayouts workspace={w} apply={apply} />}
        </> : <>
          <div className="mb-2 grid grid-cols-3 gap-2 px-1">
            {(Object.keys(presets) as (keyof typeof presets)[]).map(name =>
              <Button key={name} variant="outline" className="workspace-preset" title={presets[name]}
                onClick={() => apply(presetLayout(name, window.innerWidth))}>
                <span aria-hidden="true" className="layout-preview" data-preset={name}>
                  <span /><span /><span /><span />
                </span>
                {name}
              </Button>
            )}
          </div>
          {choices.map(({ name, icon: Icon, on, toggle }) =>
            <Label inline key={name} className="workspace-option">
              <Icon size={16} aria-hidden="true" />{name}
              <Switch size="sm" className="ml-auto" aria-label={name} checked={on} onCheckedChange={toggle} />
            </Label>)}
          <div role="group" aria-label="Chart display" className="mt-1 border-t pt-2">
            <div className="px-2 pb-1 text-xs font-medium text-muted-foreground">Chart display</div>
            {chartChoices.map(({ key, name, icon: Icon }) =>
              <Label inline key={key} className="workspace-option">
                <Icon size={16} aria-hidden="true" />{name}
                <Switch size="sm" className="ml-auto" aria-label={name} checked={w.chartDisplay[key]}
                  onCheckedChange={checked => w.setChartDisplay(current => ({ ...current, [key]: checked }))} />
              </Label>)}
          </div>
          <div className="hidden min-[941px]:flex items-center justify-between gap-2 border-t mt-2 pt-2 px-1">
            <span className="text-xs text-muted-foreground">Order panel side</span>
            <TabNav label="Order panel side" className="w-32" value={w.dock} onChange={w.setDock}
              tabs={[{ value: "left", label: "Left" }, { value: "right", label: "Right" }]} />
          </div>
        </>}
      </div>
    </PopoverContent>
  </Popover>;
}
