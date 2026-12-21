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

export function isPitchforkTool(tool: string): tool is keyof typeof pitchforks {
  return Object.hasOwn(pitchforks, tool);
}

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

const fibonacci = {
  "Fib Retracement": 2,
  "Trend-Based Fib Extension": 3,
  "Fib Channel": 3,
  "Fib Time Zone": 2,
  "Fib Speed Resistance Fan": 2,
  "Trend-Based Fib Time": 3,
  "Fib Circles": 2,
  "Fib Spiral": 2,
  "Fib Speed Resistance Arcs": 2,
  "Fib Wedge": 3,
  Pitchfan: 3,
};
const gann = {
  "Gann Box": 2,
  "Gann Square Fixed": 2,
  "Gann Square": 2,
  "Gann Fan": 2,
};
const fibGannTools = { ...fibonacci, ...gann };
export type FibGannTool = keyof typeof fibGannTools;
export function isFibGannTool(tool: string): tool is FibGannTool {
  return Object.hasOwn(fibGannTools, tool);
}
export const FIB_GANN_GROUPS = [
  { title: "Fibonacci", tools: Object.keys(fibonacci).filter(isFibGannTool) },
  { title: "Gann", tools: Object.keys(gann).filter(isFibGannTool) },
];

const patterns = {
  "XABCD Pattern": 5,
  "Cypher Pattern": 5,
  "Head and Shoulders": 7,
  "ABCD Pattern": 4,
  "Triangle Pattern": 4,
  "Three Drives Pattern": 7,
};
const waves = {
  "Elliott Impulse Wave (12345)": 6,
  "Elliott Correction Wave (ABC)": 4,
  "Elliott Triangle Wave (ABCDE)": 6,
  "Elliott Double Combo Wave (WXY)": 4,
  "Elliott Triple Combo Wave (WXYXZ)": 6,
};
const cycles = { "Cyclic Lines": 2, "Time Cycles": 2, "Sine Line": 2 };
const patternTools = { ...patterns, ...waves, ...cycles };
export type PatternTool = keyof typeof patternTools;
export type WaveTool = keyof typeof waves;
export type CycleTool = keyof typeof cycles;
export function isPatternTool(tool: string): tool is PatternTool {
  return Object.hasOwn(patternTools, tool);
}
export function isWaveTool(tool: string): tool is WaveTool {
  return Object.hasOwn(waves, tool);
}
export function isCycleTool(tool: string): tool is CycleTool {
  return Object.hasOwn(cycles, tool);
}
export const PATTERN_GROUPS = [
  { title: "Patterns", tools: Object.keys(patterns).filter(isPatternTool) },
  { title: "Elliott Waves", tools: Object.keys(waves).filter(isWaveTool) },
  { title: "Cycles", tools: Object.keys(cycles).filter(isCycleTool) },
];

const notes = {
  Text: 1,
  Note: 2,
  "Price note": 2,
  Pin: 1,
  Table: 1,
  Callout: 2,
  Comment: 1,
  "Price label": 1,
  Signpost: 1,
  "Flag mark": 1,
};
const content = { Image: 1, Post: 1, Idea: 1 };
const annotations = { ...notes, ...content };
export type AnnotationTool = keyof typeof annotations;
export function isAnnotationTool(tool: string): tool is AnnotationTool {
  return Object.hasOwn(annotations, tool);
}
export const ANNOTATION_GROUPS = [
  { title: "Text and notes", tools: Object.keys(notes).filter(isAnnotationTool) },
  { title: "Content", tools: Object.keys(content).filter(isAnnotationTool) },
];

const brushes = { Brush: 2, Highlighter: 2 };
const arrows = { "Arrow marker": 2, Arrow: 2, "Arrow mark up": 1, "Arrow mark down": 1 };
const shapes = {
  Rectangle: 2,
  "Rotated rectangle": 3,
  Path: 2,
  Circle: 2,
  Ellipse: 3,
  Polyline: 2,
  Triangle: 3,
  Arc: 3,
  Curve: 3,
  "Double curve": 4,
};
const shapeTools = { ...brushes, ...arrows, ...shapes };
export type ShapeTool = keyof typeof shapeTools;
export function isShapeTool(tool: string): tool is ShapeTool {
  return Object.hasOwn(shapeTools, tool);
}
export function isFreehand(tool: string): tool is keyof typeof brushes {
  return Object.hasOwn(brushes, tool);
}
export function isOpenEnded(tool: string): tool is "Ghost Feed" | "Path" | "Polyline" {
  return tool === "Ghost Feed" || tool === "Path" || tool === "Polyline";
}
export const SHAPE_GROUPS = [
  { title: "Brushes", tools: Object.keys(brushes).filter(isShapeTool) },
  { title: "Arrows", tools: Object.keys(arrows).filter(isShapeTool) },
  { title: "Shapes", tools: Object.keys(shapes).filter(isShapeTool) },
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
export type EditorTool = AnnotationTool | LineTool | FibGannTool | PatternTool | ShapeTool | ProjectionTool;
export function isProjectionTool(tool: string): tool is ProjectionTool {
  return Object.hasOwn(projectionTools, tool);
}
export function isEditorTool(tool: string): tool is EditorTool {
  return isAnnotationTool(tool) || isLineTool(tool) || isFibGannTool(tool) || isPatternTool(tool) || isShapeTool(tool) || isProjectionTool(tool);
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
  Rectangle: "Shift+R",
  "Fib Retracement": "F",
  "Trend Line": "T",
  "Horizontal Line": "H",
  "Horizontal Ray": "J",
  "Vertical Line": "V",
  "Cross Line": "C",
};

export const DRAWING_POINTS = {
  ...lineTools,
  ...projectionTools,
  ...fibGannTools,
  ...patternTools,
  ...shapeTools,
  ...annotations,
  Icon: 1,
  Measure: 2,
};

export const DRAWING_BLUE = "#2962ff";

export function defaultDrawingColor(tool: keyof typeof DRAWING_POINTS) {
  if (tool === "Highlighter") return "#ffd600";
  if (tool === "Arrow mark down") return "#f23645";
  if (tool === "Arrow mark up" || tool === "ABCD Pattern") return "#089981";
  return DRAWING_BLUE;
}

export const POSITION_COLORS = ["#808080", "#089981", "#f23645"];
