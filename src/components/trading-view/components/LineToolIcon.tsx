import { isWaveTool, type WaveTool, type EditorTool } from "../constants/chartDrawings";
import { waveSequences } from "../utils/patternDrawings";
import { TextIcon, BrushIcon, FibIcon, PatternIcon, LongPositionIcon, TrendLineIcon } from "./ToolBarIcons";

type SymbolShape = { path: string; dots: [number, number][] };

const shapes: Record<Exclude<EditorTool, WaveTool | "Text" | "Brush" | "XABCD Pattern" | "Fib Retracement" | "Trend Line" | "Long Position" | "Short Position">, SymbolShape> = {
  Note: { path: "M3 2H21V16H3Z M8 8V5H16V8 M12 5V13 M10 13H14 M12 16V22", dots: [[12,21]] },
  "Price note": { path: "M3 2H21V16H3Z M12 3V15 M15 6C9 2 6 8 12 9S15 16 9 12 M12 16V22", dots: [[12,21]] },
  Pin: { path: "M12 22S5 14 5 9A7 7 0 1 1 19 9Q19 13 12 22Z M15.5 9a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0", dots: [] },
  Table: { path: "M2 3H22V21H2Z M8 3V21 M2 9H22 M2 15H22", dots: [] },
  Callout: { path: "M4 3H21V16H9L4 21Z", dots: [] },
  Comment: { path: "M3 18V12a7 7 0 0 1 7-7H15a6.5 6.5 0 0 1 0 13Z", dots: [] },
  "Price label": { path: "M4 20 9 15H22V2H5V19", dots: [[4,20]] },
  Signpost: { path: "M12 19a9 9 0 1 1 .01 0 M12 19V24 M12 5 13.4 8.5 17 9 14.2 11.4 15 15 12 13 9 15 9.8 11.4 7 9 10.6 8.5Z", dots: [] },
  "Flag mark": { path: "M4 21V4H21L16 10 21 15H7L4 21", dots: [] },
  Image: { path: "M4 2H20Q22 2 22 4V20Q22 22 20 22H4Q2 22 2 20V4Q2 2 4 2 M2 19 8 12 16 22 M12 17 18 10 22 15", dots: [[8,8]] },
  Post: { path: "M4 3H9L21 21H16Z M4 21 11 13 M14 10 20 3", dots: [] },
  Idea: { path: "M9 17Q9 14 7 12A6.5 6.5 0 1 1 17 12Q15 14 15 17Z M9 19H15 M10 21H14 M12 17V10 M9 10H15", dots: [] },
  Highlighter: { path: "M14 1 7 8 5 15 2 19 9 22 13 19 18 18 23 13 M7 8l11 10 M5 15l8 4", dots: [] },
  "Arrow marker": { path: "M2 20 13 7 10 5 22 2 19 14 17 11 4 22Z", dots: [] },
  Arrow: { path: "M3 21 21 3 M12 7l9-4-4 9-1-5Z", dots: [[3,21],[21,3]] },
  "Arrow mark up": { path: "M3 14 12 3 21 14H16V21H8V14Z", dots: [] },
  "Arrow mark down": { path: "M3 10 12 21 21 10H16V3H8V10Z", dots: [] },
  Rectangle: { path: "M3 3H21V21H3Z", dots: [[3,3],[21,3],[21,21],[3,21]] },
  "Rotated rectangle": { path: "M2 15 14 2 22 9 10 22Z", dots: [[2,15],[14,2],[22,9],[10,22],[8,8.5],[16,15.5]] },
  Path: { path: "M2 13 8 7 14 16 22 6 M16 7 22 6 22 12", dots: [[2,13],[8,7],[14,16]] },
  Circle: { path: "M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0", dots: [[12,12],[22,12]] },
  Ellipse: { path: "M22 12a10 8 0 1 1-20 0 10 8 0 1 1 20 0", dots: [[2,12],[22,12],[12,4],[12,20]] },
  Polyline: { path: "M3 19 5 10 13 3H21V12H12V21Z", dots: [[3,19],[5,10],[13,3],[21,3],[21,12],[12,12],[12,21]] },
  Triangle: { path: "M4 4V21H20Z", dots: [[4,4],[4,21],[20,21]] },
  Arc: { path: "M4 20 20 4Q24 24 4 20", dots: [[4,20],[20,4],[17,17]] },
  Curve: { path: "M3 20Q4 4 21 3", dots: [[3,20],[8,8],[21,3]] },
  "Double curve": { path: "M3 21C27 21-3 3 21 3", dots: [[3,21],[13,19],[11,5],[21,3]] },
  "Cypher Pattern": { path: "M3 20 6 3 12 11 19 4 21 17 12 11Z M6 3 21 17", dots: [[3,20],[6,3],[12,11],[19,4],[21,17]] },
  "Head and Shoulders": { path: "M1 21 5 10 8 17 12 3 16 17 19 10 23 21 M1 17H23", dots: [[1.8,21],[5,10],[8,17],[12,3],[16,17],[19,10],[22.2,21]] },
  "ABCD Pattern": { path: "M5 5 2 20 19 18 22 3 5 5 19 18", dots: [[5,5],[2,20],[19,18],[22,3]] },
  "Triangle Pattern": { path: "M2 2V22L23 12Z M2 2 10 16 18 10 M2 22 10 16", dots: [[2,2],[2,22],[10,16],[18,10]] },
  "Three Drives Pattern": { path: "M2 5 2 16 8 7 8 19 15 10 15 22 22 3 M2 5 21 13 M2 16 15 22", dots: [[2,5],[2,16],[8,7],[8,19],[15,10],[15,22],[22,3]] },
  "Cyclic Lines": { path: "M3 2V22 M9 2V22 M15 2V22 M21 2V22", dots: [[3,12],[9,12]] },
  "Time Cycles": { path: "M0 7Q5 7 5 15C5 4 18 4 18 15Q18 7 24 7", dots: [[5,15],[18,15]] },
  "Sine Line": { path: "M1 13C2 1 8 1 12 12S22 23 23 11", dots: [[6,5],[18,19]] },
  "Trend-Based Fib Extension": { path: "M3 15V8L18 3 M3 15H23 M3 18H23 M3 21H23", dots: [[3,15],[3,8],[18,3]] },
  "Fib Channel": { path: "M3 11 21 2 M3 18 21 9 M3 23 21 14", dots: [[3,11],[21,2],[3,18]] },
  "Fib Time Zone": { path: "M4 2V22 M4 8L12 17 M12 2V22 M17 2V22 M23 2V22", dots: [[4,8],[12,17]] },
  "Fib Speed Resistance Fan": { path: "M3 21 23 1 M3 21 11 1 M3 21 23 13 M3 1V21H23 M3 7H17V21", dots: [[3,21],[17,7]] },
  "Trend-Based Fib Time": { path: "M2 7 7 20H13 M13 2V20 M18 2V22 M22 2V22", dots: [[2,7],[7,20],[13,20]] },
  "Fib Circles": { path: "M22.5 12a10.5 10.5 0 1 1-21 0a10.5 10.5 0 1 1 21 0 M20 12a8 8 0 1 1-16 0a8 8 0 1 1 16 0 M17 12a5 5 0 1 1-10 0a5 5 0 1 1 10 0", dots: [[5,20],[19,4]] },
  "Fib Spiral": { path: "M2 8C10 0 22 7 18 16C15 24 4 21 5 14C6 8 14 9 14 14C14 18 9 18 10 14L22 2", dots: [[11,14],[18,7]] },
  "Fib Speed Resistance Arcs": { path: "M1 7a11 11 0 0 0 22 0M4 7a8 8 0 0 0 16 0M7 7a5 5 0 0 0 10 0", dots: [[12,7],[12,15]] },
  "Fib Wedge": { path: "M3 3V21H21 M3 7A14 14 0 0 1 17 21 M3 11A10 10 0 0 1 13 21 M3 15A6 6 0 0 1 9 21", dots: [[3,3],[3,21],[21,21]] },
  Pitchfan: { path: "M3 21 23 2 M3 21 9 1 M3 21 15 1 M3 21 23 12 M3 21 23 19 M7 9 17 18", dots: [[3,21],[7,9],[17,18]] },
  "Gann Box": { path: "M2 2H22V22H2Z M2 9H22 M2 15H22 M9 2V22 M15 2V22", dots: [[2,22],[22,2]] },
  "Gann Square Fixed": { path: "M2 2H22V22H2Z M12 2V22 M2 12H22 M2 22 22 2 M2 22 12 2 M2 22 22 12 M2 2A20 20 0 0 1 22 22 M2 12A10 10 0 0 1 12 22", dots: [[2,22]] },
  "Gann Square": { path: "M2 2H22V22H2Z M12 2V22 M2 12H22 M2 22 22 2 M2 22 12 2 M2 22 22 12 M2 2A20 20 0 0 1 22 22 M2 12A10 10 0 0 1 12 22", dots: [[2,22],[22,2]] },
  "Gann Fan": { path: "M3 21 23 1 M3 21 8 1 M3 21 13 1 M3 21 23 11 M3 21 23 17", dots: [[3,21],[15,9]] },
  Forecast: { path: "M5 4v4m0 8v3M3 8h4v8H3z M12 2v4m0 6v5M10 6h4v6h-4z M19 3v6m-2-2 2 2 2-2", dots: [[19,14]] },
  "Bars Pattern": { path: "M4 5v5m0 7v3M3 10h2v7H3z M9 3v4m0 6v4M8 7h2v6H8z M15 6v5m0 5v4M14 11h2v5h-2z M20 2v5m0 6v4M19 7h2v6h-2z", dots: [] },
  "Ghost Feed": { path: "M1 18 23 7M6 11v3m0 5v2M5 14h2v5H5z M12 5v5m0 6v3M11 10h2v6h-2z M18 3v3m0 6v4M17 6h2v6h-2z", dots: [[2,18],[22,7]] },
  Projection: { path: "M3 3v18h18A18 18 0 0 0 3 3Z", dots: [[3,3],[3,21],[21,21]] },
  "Anchored VWAP": { path: "M1 17Q14 16 23 7 M5 12v3m0 4v3M3 15h4v4H3z M12 3v5m0 9v4M10 8h4v9h-4z M19 2v3m0 7v6M17 5h4v7h-4z", dots: [] },
  "Fixed Range Volume Profile": { path: "M2 2v18M22 4v18 M2 5h7v3H2m0 0h12v3H2m0 0h8v3H2m0 0h4v3H2", dots: [[2,20],[22,4]] },
  "Price Range": { path: "M2 3h18M4 21h18M12 6v12m-3-9 3-3 3 3m-6 6 3 3 3-3", dots: [[20,3],[4,21]] },
  "Date Range": { path: "M3 2v18M21 4v18M6 12h12m-9-3-3 3 3 3m6-6 3 3-3 3", dots: [[3,20],[21,4]] },
  "Date and Price Range": { path: "M3 3h18v18H3zM6 12h12M12 6v12m-2-10 2-2 2 2m-4 8 2 2 2-2M8 10l-2 2 2 2m8-4 2 2-2 2", dots: [[3,21],[21,3]] },
  Ray: { path: "M4 20 22 2", dots: [[4,20],[12,12]] },
  "Info Line": { path: "M3 20 20 3 M15 15h6q2 0 2 2v3q0 2-2 2h-6q-2 0-2-2v-3q0-2 2-2Z", dots: [[3,20],[20,3]] },
  "Extended Line": { path: "M2 22 22 2", dots: [[8,16],[16,8]] },
  "Trend Angle": { path: "M3 20 20 3 M3 20h19 M12 20a9 9 0 0 0-2.64-6.36", dots: [[3,20],[20,3]] },
  "Horizontal Line": { path: "M2 12h20", dots: [[12,12]] },
  "Horizontal Ray": { path: "M4 12h18", dots: [[4,12]] },
  "Vertical Line": { path: "M12 2v20", dots: [[12,12]] },
  "Cross Line": { path: "M12 2v20 M2 12h20", dots: [[12,12]] },
  "Parallel Channel": { path: "M3 18 17 4 M8 22 22 8", dots: [[3,18],[17,4],[15,15]] },
  "Regression Trend": { path: "M3 11 21 2v11L3 22Z M3 16.5l18-9", dots: [[3,16.5],[21,7.5]] },
  "Flat Top/Bottom": { path: "M3 11 21 4 M3 19H21", dots: [[3,11],[21,4],[3,19]] },
  "Disjoint Channel": { path: "M3 5 21 12 M3 14 21 21", dots: [[3,5],[21,12],[3,14]] },
  Pitchfork: { path: "M3 14 15 2 M8 19 20 7 M14 22l8-8 M3 14l11 8", dots: [[3,14],[8,19],[14,22]] },
  "Schiff Pitchfork": { path: "M3 11l9-9 M3 21 20 4 M15 21l7-7 M3 11l12 10H3", dots: [[3,11],[3,21],[15,21]] },
  "Modified Schiff Pitchfork": { path: "M3 12 13 2 M3 21 20 4 M15 21l7-7 M3 12l12 9H3 M3 12v9", dots: [[3,12],[3,21],[15,21]] },
  "Inside Pitchfork": { path: "M4 20 11 2 M10 21 17 3 M16 22l6-16 M4 20l12 2L6 12", dots: [[4,20],[6,12],[16,22]] },
};

export default function LineToolIcon({ tool }: { tool: EditorTool }) {
  if (tool === "Text") return <TextIcon />;
  if (tool === "Brush") return <BrushIcon />;
  if (tool === "XABCD Pattern") return <PatternIcon />;
  if (isWaveTool(tool)) {
    const sequence = waveSequences[tool];
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <g fill="currentColor" fontSize="8" fontWeight="600" textAnchor="middle">
          <text x="8" y="8">{sequence[0]}</text>
          <text x="21" y="8">{sequence.at(-1)}</text>
        </g>
        <g stroke="currentColor" fill="var(--line-surface, var(--terminal-card))">
          <path d="M2 19 8 13 15 19 21 13" fill="none" />
          <circle cx="2" cy="19" r="1.8" /><circle cx="8" cy="13" r="1.8" />
          <circle cx="15" cy="19" r="1.8" /><circle cx="21" cy="13" r="1.8" />
        </g>
      </svg>
    );
  }
  if (tool === "Fib Retracement") return <FibIcon />;
  if (tool === "Trend Line") return <TrendLineIcon />;
  if (tool === "Long Position" || tool === "Short Position") {
    return <svg viewBox="0 0 26 26" aria-hidden="true" style={{ transform: tool === "Short Position" ? "scaleY(-1)" : undefined }}><LongPositionIcon /></svg>;
  }
  const { path, dots } = shapes[tool];
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1" aria-hidden="true">
      <path d={path} />
      {dots.map(([x, y]) => (
        <circle key={x + "-" + y} cx={x} cy={y} r="2" fill="var(--line-surface, var(--terminal-card))" />
      ))}
    </svg>
  );
}
