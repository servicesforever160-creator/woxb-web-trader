import type { TerminalTab } from "../settings-bar/SettingsBar";

export type WorkspaceLayout = {
  density: "regular" | "compact";
  dock: "left" | "right";
  focus: boolean;
  tabs: boolean;
  status: boolean;
  locked?: boolean;
  filterOpen?: boolean;
  order: boolean;
  sidebar: TerminalTab;
  sidebarWidth: number; // pixels, zero when collapsed
  positions: number; // percentage of the chart area, zero when collapsed
};

export const defaultSidebarWidth = 260;
export const defaultPositions = 31;

export const presets = {
  Default: "Restore the standard terminal layout",
  Chart: "Maximize the chart and hide the order panel",
  Review: "Give positions half the workspace",
};

export function presetLayout(name: keyof typeof presets, width: number): WorkspaceLayout {
  return {
    density: "regular",
    dock: "right",
    focus: name === "Chart",
    tabs: true,
    status: true,
    order: name === "Default" && width > 940,
    sidebar: "market-watch",
    sidebarWidth: name === "Review" || width <= 700 ? 0 : defaultSidebarWidth,
    positions: name === "Review" ? 50 : defaultPositions,
  };
}

export type SavedLayout = { name: string; layout: WorkspaceLayout };

function isLayout(layout: WorkspaceLayout) {
  return layout
    && ["regular", "compact"].includes(layout.density)
    && ["left", "right"].includes(layout.dock)
    && ["market-watch", "calendar", "alarm", "scripts", "settings"].includes(layout.sidebar)
    && [layout.focus, layout.tabs, layout.status, layout.order].every(value => typeof value === "boolean")
    && [layout.locked, layout.filterOpen].every(value => value === undefined || typeof value === "boolean")
    && Number.isFinite(layout.sidebarWidth) && layout.sidebarWidth >= 0 && layout.sidebarWidth <= 760
    && Number.isFinite(layout.positions) && layout.positions >= 0 && layout.positions <= 100;
}

export function readLayouts(key: string): SavedLayout[] {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? "[]");
    return Array.isArray(saved) ? saved.filter(item => typeof item?.name === "string" && item.name.trim() && isLayout(item.layout)) : [];
  } catch {
    return [];
  }
}

export function readStartupLayout(key: string): WorkspaceLayout | undefined {
  try {
    const layout = JSON.parse(localStorage.getItem(key) ?? "null");
    return isLayout(layout) ? layout : undefined;
  } catch {
    return undefined;
  }
}
