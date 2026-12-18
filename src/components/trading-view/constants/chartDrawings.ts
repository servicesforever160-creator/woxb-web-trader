const lines = {
  "Trend Line": 2,
  Ray: 2,
  "Info Line": 2,
  "Extended Line": 2,
  "Trend Angle": 2,
  "Horizontal Line": 1,
  "Horizontal Ray": 1,
  "Vertical Line": 1,
  "Cross Line": 1,
};

const channels = {
  "Parallel Channel": 3,
  "Regression Trend": 2,
  "Flat Top/Bottom": 3,
  "Disjoint Channel": 3,
};

const pitchforks = {
  Pitchfork: 3,
  "Schiff Pitchfork": 3,
  "Modified Schiff Pitchfork": 3,
  "Inside Pitchfork": 3,
};

const lineTools = { ...lines, ...channels, ...pitchforks };
export type LineTool = keyof typeof lineTools;
export function isLineTool(tool: string): tool is LineTool {
  return Object.hasOwn(lineTools, tool);
}

export const LINE_GROUPS = [
  { title: "Lines", tools: Object.keys(lines).filter(isLineTool) },
  { title: "Channels", tools: Object.keys(channels).filter(isLineTool) },
  { title: "Pitchforks", tools: Object.keys(pitchforks).filter(isLineTool) },
];

const projections = {
  "Long Position": 1,
  "Short Position": 1,
  Forecast: 2,
  "Bars Pattern": 2,
  "Ghost Feed": 2, // Minimum points. The user chooses when to finish the path.
  Projection: 3,
};
const volumeTools = { "Anchored VWAP": 1, "Fixed Range Volume Profile": 2 };
const measurers = { "Price Range": 2, "Date Range": 2, "Date and Price Range": 2 };
const projectionTools = { ...projections, ...volumeTools, ...measurers };
export type ProjectionTool = keyof typeof projectionTools;
export type EditorTool = LineTool | ProjectionTool;
export function isProjectionTool(tool: string): tool is ProjectionTool {
  return Object.hasOwn(projectionTools, tool);
}
export function isEditorTool(tool: string): tool is EditorTool {
  return isLineTool(tool) || isProjectionTool(tool);
}
export function isPositionTool(tool: string): tool is "Long Position" | "Short Position" {
  return tool === "Long Position" || tool === "Short Position";
}
export const PROJECTION_GROUPS = [
  { title: "Projection", tools: Object.keys(projections).filter(isProjectionTool) },
  { title: "Volume-Based", tools: Object.keys(volumeTools).filter(isProjectionTool) },
  { title: "Measurer", tools: Object.keys(measurers).filter(isProjectionTool) },
];

export const LINE_SHORTCUTS: Partial<Record<EditorTool, string>> = {
  "Trend Line": "T",
  "Horizontal Line": "H",
  "Horizontal Ray": "J",
  "Vertical Line": "V",
  "Cross Line": "C",
};

export const DRAWING_POINTS = {
  ...lineTools,
  ...projectionTools,
  "Fib Retracement": 2,
  "XABCD Pattern": 5,
  Brush: 2,
  Text: 1,
  Icon: 1,
  Measure: 2,
};

export const FIB_LEVELS = [
  { level: 0, color: "#787b86" },
  { level: 0.236, color: "#f23645" },
  { level: 0.382, color: "#ff9800" },
  { level: 0.5, color: "#4caf50" },
  { level: 0.618, color: "#089981" },
  { level: 0.786, color: "#00bcd4" },
  { level: 1, color: "#787b86" },
];
export const DRAWING_BLUE = "#2962ff";
export const POSITION_COLORS = ["#808080", "#089981", "#f23645"];
