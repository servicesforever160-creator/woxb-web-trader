import type { EditorTool } from "../constants/chartDrawings";
import { LongPositionIcon, TrendLineIcon } from "./ToolBarIcons";

type SymbolShape = { path: string; dots: [number, number][] };

const shapes: Record<Exclude<EditorTool, "Trend Line" | "Long Position" | "Short Position">, SymbolShape> = {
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
