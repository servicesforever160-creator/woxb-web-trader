import type { Time } from "lightweight-charts";
import type { DRAWING_POINTS } from "../constants/chartDrawings";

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
  activeAnchor?: number;
};

export type ToolbarAction =
  | DrawingTool
  | "Cross"
  | "Zoom In"
  | "Magnet Mode"
  | "Keep drawing"
  | "Lock all drawings"
  | "Hide all drawings"
  | "Remove drawings"
  | "Show Object Tree";
