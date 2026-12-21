export interface WebTraderWorkspace {
  layout: "default" | "chart" | "review";
  focusMode: boolean;
  compactMode: boolean;
  instrumentTabs: boolean;
  statusBar: boolean;
  gridLines: boolean;
  drawingToolbar: boolean;
  candleCountdown: boolean;
  orderPanelSide: "left" | "right";
}

export interface WebTraderSavedLayout {
  name: string;
  workspace: WebTraderWorkspace;
}

export interface WebTraderPreferences extends WebTraderWorkspace {
  savedLayouts: WebTraderSavedLayout[];
  signals: boolean;
  hmrPeriods: boolean;
  priceAlertsOnChart: boolean;
  openPositions: boolean;
  orderLevels: boolean;
  orderAndPositionAlignment: "left" | "center" | "right";
  economicCalendar: boolean;
  highImpact: boolean;
  middleImpact: boolean;
  lowImpact: boolean;
  lowestImpact: boolean;
  priceAlertSound: boolean;
  closingSound: boolean;
  setTpSlAutomatically: boolean;
  openOrderMode: "regular" | "one-click" | "risk-calculator";
  priceSource: "bid" | "ask";
  timeZone: string;
  showOrderPanel: boolean;
  colorTheme: "light" | "dark";
}

export interface WebTraderSettings {
  id: string | null;
  type: "preferences";
  status: "active";
  created_at: string | null;
  updated_at: string | null;
  settings: WebTraderPreferences;
}
