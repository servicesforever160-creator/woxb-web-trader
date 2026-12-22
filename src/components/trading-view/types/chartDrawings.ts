import type { Time } from "lightweight-charts";
import type { DRAWING_POINTS } from "../constants/chartDrawings";
import type { ChartCandle } from "./chart";
import type { MarkerTab } from "../constants/chartMarkers";

export type DrawingTool = keyof typeof DRAWING_POINTS;

export type DrawingPoint = {
  time: Time;
  price: number;
  barOffset: number;
};

export type ChartDrawing = {
  id: number;
  tool: DrawingTool;
  points: DrawingPoint[];
  text?: string;
  marker?: MarkerTab;
  editingText?: boolean;
  screenAnchor?: { x: number; y: number };
  cells?: string[][];
  tableCellSize?: { width: number; height: number };
  url?: string;
  image?: string;
  imageWidth?: number;
  activeAnchor?: number;
  selected?: boolean;
  locked?: boolean;
  caption?: string;
  closed?: boolean;
  style?: LineStyle;
  pattern?: ChartCandle[];
  position?: PositionInputs;
  positionEntryTime?: number;
  positionExit?: { level: "SL" | "TP"; time: number; start: number; entry: number; target: number; stop: number };
  ghost?: GhostInputs;
};

export type GhostInputs = {
  tick: number;
  range: number;
  variance: number;
  seed: number;
};

export type PositionInputs = {
  precision: number;
  balance: number;
  risk: number;
  quantityPrecision: number;
};

export type LineStyle = {
  markerSize?: number;
  targetColor?: string;
  stopColor?: string;
  targetOpacity?: number;
  stopOpacity?: number;
  alwaysShowStats?: boolean;
  textColor?: string;
  textSize?: number;
  tableBackground?: string;
  showCoordinates?: boolean;
  color?: string;
  width?: number;
  dash?: "solid" | "dashed" | "dotted";
  fill?: boolean;
  showLevels?: boolean;
  showPointLabels?: boolean;
  showRatios?: boolean;
  showGuides?: boolean;
  waveNotation?: "Plain" | "Parentheses" | "Brackets";
  showWaveOrigin?: boolean;
  extendLeft?: boolean;
  cycleLines?: boolean;
  hiddenLevels?: number[];
  reversed?: boolean;
  extendRight?: boolean;
  fullCircles?: boolean;
  showFans?: boolean;
  showArcs?: boolean;
  deviation?: number;
  showCorrelation?: boolean;
  profileRows?: number;
  ghostRange?: number;
  ghostVariance?: number;
  ghostUp?: string;
  ghostDown?: string;
  ghostBorder?: string;
  ghostWick?: string;
  ghostOpacity?: number;
  mirrored?: boolean;
  flipped?: boolean;
};

export type MagnetStrength = "Weak" | "Strong";

export type ToolbarAction =
  | DrawingTool
  | "Cross"
  | "Zoom In"
  | "Zoom Out"
  | "Magnet Mode"
  | "Keep drawing"
  | "Lock all drawings"
  | "Lock indicators"
  | "Lock all"
  | "Hide all drawings"
  | "Remove drawings"
  | "Show Object Tree";
