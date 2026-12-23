import type { WebTraderSavedLayout, WebTraderWorkspace } from "@/src/services/api/settings/settings.types";
import type { TerminalTab } from "../settings-bar/SettingsBar";

export const defaultChartDisplay = { grid: true, toolbar: true, countdown: false };
export type ChartDisplay = typeof defaultChartDisplay;

export type WorkspaceLayout = {
  preset?: WebTraderWorkspace["layout"];
  chartDisplay?: ChartDisplay;
  density: "regular" | "compact";
  dock: "left" | "right";
  focus: boolean;
  tabs: boolean;
  status: boolean;
  order: boolean;
  sidebar: TerminalTab;
  sidebarWidth: number; // pixels, zero when collapsed
  positions: number; // percentage of the chart area, zero when collapsed
};

export const defaultSidebarWidth = 260;
export const defaultPanelSizes = { sidebarWidth: 0, positions: 0 };

export const presets = {
  Default: "Restore the standard terminal layout",
  Chart: "Maximize the chart and hide the order panel",
  Review: "Give positions half the workspace",
};

export function presetLayout(name: keyof typeof presets, width: number): WorkspaceLayout {
  return {
    preset: name === "Chart" ? "chart" : name === "Review" ? "review" : "default",
    chartDisplay: defaultChartDisplay,
    density: "regular",
    dock: "right",
    focus: name === "Chart",
    tabs: true,
    status: true,
    order: name === "Default" && width > 940,
    sidebar: "market-watch",
    sidebarWidth: name === "Chart" && width > 700 ? defaultSidebarWidth : defaultPanelSizes.sidebarWidth,
    positions: name === "Review" ? 50 : name === "Chart" ? 31 : defaultPanelSizes.positions,
  };
}

export type SavedLayout = { name: string; layout: WorkspaceLayout };

const workspacePresets = {
  default: "Default",
  chart: "Chart",
  review: "Review",
} as const;

export function toWorkspacePreference(layout: WorkspaceLayout): WebTraderWorkspace {
  const display = layout.chartDisplay ?? defaultChartDisplay;

  return {
    layout: layout.preset ?? (layout.focus ? "chart" : layout.positions === 50 ? "review" : "default"),
    focusMode: layout.focus,
    compactMode: layout.density === "compact",
    instrumentTabs: layout.tabs,
    statusBar: layout.status,
    gridLines: display.grid,
    drawingToolbar: display.toolbar,
    candleCountdown: display.countdown,
    orderPanelSide: layout.dock,
  };
}

export function fromWorkspacePreference(
  workspace: WebTraderWorkspace,
  width: number,
  local?: WorkspaceLayout,
): WorkspaceLayout {
  const defaults = presetLayout(workspacePresets[workspace.layout] ?? "Default", width);

  return {
    ...defaults,
    ...local,
    preset: defaults.preset,
    density: workspace.compactMode ? "compact" : "regular",
    dock: workspace.orderPanelSide,
    focus: workspace.focusMode,
    tabs: workspace.instrumentTabs,
    status: workspace.statusBar,
    chartDisplay: {
      grid: workspace.gridLines,
      toolbar: workspace.drawingToolbar,
      countdown: workspace.candleCountdown,
    },
  };
}

export function toSavedLayoutPreference({ name, layout }: SavedLayout): WebTraderSavedLayout {
  return { name, workspace: toWorkspacePreference(layout) };
}

export function fromSavedLayoutPreference(
  { name, workspace }: WebTraderSavedLayout,
  width: number,
  local?: WorkspaceLayout,
): SavedLayout {
  return { name, layout: fromWorkspacePreference(workspace, width, local) };
}

export function isLayout(layout: WorkspaceLayout) {
  return layout
    && (layout.preset === undefined || Object.hasOwn(workspacePresets, layout.preset))
    && ["regular", "compact"].includes(layout.density)
    && ["left", "right"].includes(layout.dock)
    && ["market-watch", "calendar", "alarm", "scripts", "settings"].includes(layout.sidebar)
    && [layout.focus, layout.tabs, layout.status, layout.order].every(value => typeof value === "boolean")
    && (layout.chartDisplay === undefined || [layout.chartDisplay?.grid, layout.chartDisplay?.toolbar,
      layout.chartDisplay?.countdown ?? false].every(value => typeof value === "boolean"))
    && Number.isFinite(layout.sidebarWidth) && layout.sidebarWidth >= 0 && layout.sidebarWidth <= 760
    && Number.isFinite(layout.positions) && layout.positions >= 0 && layout.positions <= 100;
}

export function readLayouts(key: string): SavedLayout[] {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? "[]");
    if (!Array.isArray(saved)) return [];
    return saved.filter(item => typeof item?.name === "string" && item.name.trim() && isLayout(item.layout))
      .map((item: SavedLayout) => {
        const display = item.layout.chartDisplay;
        // Older layouts had a text-size switch in place of the countdown.
        if (display) item.layout.chartDisplay = {
          grid: display.grid, toolbar: display.toolbar, countdown: display.countdown ?? false,
        };
        return item;
      });
  } catch {
    return [];
  }
}
