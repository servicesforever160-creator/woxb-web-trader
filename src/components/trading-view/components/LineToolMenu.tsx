import { useInitialData } from "@/src/terminal/initialData";
import { Button } from "@/src/components/ui/button";
import { useEffect, useEffectEvent, useMemo, useState } from "react";
import { useToolMenu } from "./useToolMenu";
import { Check, ChevronRight, CircleHelp, Star } from "lucide-react";
import { getFavoriteDrawingTools } from "@/src/services/api/drawings/get-favorite-drawing-tools.api";
import { saveFavoriteDrawingTools } from "@/src/services/api/drawings/save-favorite-drawing-tools.api";
import { chartRecordItems, useChartRecord, type ChartRecordApi } from "../useChartRecord";
import { ANNOTATION_GROUPS, isAnnotationTool, SHAPE_GROUPS, isShapeTool, PATTERN_GROUPS, isPatternTool, FIB_GANN_GROUPS, isFibGannTool, isLineTool, isProjectionTool, LINE_GROUPS, PROJECTION_GROUPS, LINE_SHORTCUTS, type ShapeTool, type EditorTool } from "../constants/chartDrawings";
import type { DrawingTool } from "../types/chartDrawings";
import LineToolIcon from "./LineToolIcon";
import "./LineToolMenu.css";

const shapeHelp: Record<ShapeTool, string> = {
  Brush: "Drag across the chart to draw a freehand stroke.",
  Highlighter: "Drag to highlight prices. Change the stroke width from the drawing toolbar.",
  "Arrow marker": "Drag from the tail to the tip to place a solid arrow.",
  Arrow: "Click the start and end points, or drag from the tail to the tip.",
  "Arrow mark up": "Click the price you want the green arrow to point to.",
  "Arrow mark down": "Click the price you want the red arrow to point to.",
  Rectangle: "Drag between opposite corners. Hold Shift to draw a square.",
  "Rotated rectangle": "Set two points for the first edge, then a third for the width.",
  Path: "Click to add points. Double-click the last point or press Enter to finish with an arrow.",
  Circle: "Set the center, then click the outer edge.",
  Ellipse: "Set the two ends of the axis, then click to adjust the width.",
  Polyline: "Click the first point to close the shape. Double-click the last point to leave it open.",
  Triangle: "Click to place the three corners.",
  Arc: "Place the endpoints, then click a third point on the arc.",
  Curve: "Place the endpoints, then click where the curve should bend.",
  "Double curve": "Place the endpoints, then set the two bends in order from start to end.",
};

const menus = {
  Text: { name: "Text and notes", groups: ANNOTATION_GROUPS, accepts: isAnnotationTool, favoritesKey: "woxb.chart.favoriteNotes" },
  Brush: { name: "Brushes, arrows and shapes", groups: SHAPE_GROUPS, accepts: isShapeTool, favoritesKey: "woxb.chart.favoriteShapes" },
  "Trend Line": { name: "Line tools", groups: LINE_GROUPS, accepts: isLineTool, favoritesKey: "woxb.chart.favoriteLines" },
  "Long Position": { name: "Projection and measurement tools", groups: PROJECTION_GROUPS, accepts: isProjectionTool, favoritesKey: "woxb.chart.favoriteProjections" },
  "XABCD Pattern": { name: "Patterns, Elliott Waves and Cycles", groups: PATTERN_GROUPS, accepts: isPatternTool, favoritesKey: "woxb.chart.favoritePatterns" },
  "Fib Retracement": { name: "Fibonacci and Gann tools", groups: FIB_GANN_GROUPS, accepts: isFibGannTool, favoritesKey: "woxb.chart.favoriteFibGann" },
};

export function isToolMenu(name: string): name is keyof typeof menus {
  return Object.hasOwn(menus, name);
}

function readFavorites(favoritesKey: string, accepts: (name: string) => name is EditorTool): EditorTool[] {
  try {
    const saved = JSON.parse(localStorage.getItem(favoritesKey) ?? "[]");
    return Array.isArray(saved) ? saved.filter((item: unknown) => typeof item === "string" && accepts(item)) : [];
  } catch {
    return [];
  }
}

const favoritesApi: ChartRecordApi<EditorTool> = {
  load: async (signal) => chartRecordItems(await getFavoriteDrawingTools(signal), "favorite_drawing_tools"),
  save: (favorite_drawing_tools, revision) => saveFavoriteDrawingTools({ favorite_drawing_tools, revision }),
};

export function useFavoriteDrawingTools(signedIn: boolean) {
  const [initial] = useState(() => [...new Set(Object.values(menus).flatMap(({ favoritesKey, accepts }) =>
    readFavorites(favoritesKey, accepts),
  ))]);
  const initialTools = useInitialData("tools");
  const api = useMemo<ChartRecordApi<EditorTool>>(() => ({
    ...favoritesApi,
    load: async (signal) => {
      const result = await initialTools();
      return result ? chartRecordItems(result, "favorite_drawing_tools") : favoritesApi.load(signal);
    },
  }), [initialTools]);
  const record = useChartRecord(signedIn ? "favorite-drawing-tools" : undefined, api, initial);

  useEffect(() => {
    if (signedIn) return;
    try {
      for (const { favoritesKey, accepts } of Object.values(menus)) {
        localStorage.setItem(favoritesKey, JSON.stringify(record.items.filter(accepts)));
      }
    } catch {
      // The toolbar can still keep favorites for this session.
    }
  }, [record.items, signedIn]);

  return {
    ...record,
    toggle: (tool: EditorTool) => record.setItems((current) => current.includes(tool)
      ? current.filter((item) => item !== tool)
      : [...current, tool]),
  };
}

type Props = {
  active: Partial<Record<EditorTool, boolean>>;
  initial: keyof typeof menus;
  selectedDrawing?: DrawingTool;
  onOpenChange?: (open: boolean) => void;
  onSelect: (tool: EditorTool) => void;
  favoriteTools: ReturnType<typeof useFavoriteDrawingTools>;
};

export default function LineToolMenu({ active, initial, selectedDrawing, onOpenChange, onSelect, favoriteTools }: Props) {
  const projection = initial === "Long Position";
  const fib = initial === "Fib Retracement";
  const notes = initial === "Text";
  const shapes = initial === "Brush" || notes;
  const patterns = initial === "XABCD Pattern";
  const { name, groups, accepts } = menus[initial];
  const { menuId, menu, trigger, open, setOpen, navigate } = useToolMenu(false, fib || patterns || shapes);
  const [help, setHelp] = useState<ShapeTool>();
  const [lastChosen, setLastChosen] = useState<EditorTool>();
  const selected = selectedDrawing && accepts(selectedDrawing) ? selectedDrawing : lastChosen ?? (shapes ? initial : undefined);
  const activeTool = Object.keys(active).find((key): key is EditorTool => accepts(key) && !!active[key]);
  const iconTool = activeTool ?? selected ?? initial;
  const favorites = favoriteTools.items.filter(accepts);

  function choose(tool: EditorTool) {
    menu.current?.hidePopover();
    setLastChosen(tool);
    onSelect(tool);
  }

  const shortcut = useEffectEvent((event: KeyboardEvent) => {
    if (!event.altKey || event.metaKey || event.ctrlKey || event.defaultPrevented
      || event.repeat || event.isComposing
      || document.querySelector('[aria-modal="true"], dialog[open]')
      || (event.target instanceof Element && event.target.closest('input, textarea, select, [contenteditable], [role="textbox"]'))) return;
    const key = (event.shiftKey ? "Shift+" : "") + event.key.toUpperCase();
    const tool = groups.flatMap<EditorTool>(({ tools }) => tools)
      .find(item => LINE_SHORTCUTS[item] === key);
    if (tool) {
      event.preventDefault();
      choose(tool);
    }
  });

  useEffect(() => {
    if (projection || patterns || notes) return;
    const onKeyDown = (event: KeyboardEvent) => shortcut(event);
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [projection, patterns, notes]);

  return (
    <>
      <Button variant="unstyled"
        ref={trigger}
        className="line-tools-trigger"
        type="button"
        title={iconTool + " · " + name}
        aria-label={iconTool + " · " + name}
        aria-pressed={!!activeTool}
        aria-expanded={open}
        popoverTarget={menuId}
      >
        <LineToolIcon tool={iconTool} />
        <ChevronRight className="line-disclosure" />
      </Button>
      <div
        ref={menu}
        id={menuId}
        className="line-tools-menu"
        popover="auto"
        data-popover-animation="exness"
        data-side="right"
        data-starting-style={open ? undefined : ""}
        role="group"
        aria-label={name}
        data-projection={projection}
        data-fibonacci={fib}
        data-patterns={patterns}
        data-shapes={shapes}
        data-notes={notes}
        onToggle={event => {
          const next = event.newState === "open";
          if (!next) setHelp(undefined);
          setOpen(next);
          onOpenChange?.(next);
        }}
        onKeyDown={navigate}
      >
        {favoriteTools.error && (
          <Button variant="outline" size="sm" type="button" title={favoriteTools.error} onClick={favoriteTools.retry}>
            Retry favorites
          </Button>
        )}
        {favorites.length > 0 && (
          <div className="line-tool-favorites" role="group" aria-label={"Favorite " + name.toLowerCase()}>
            {favorites.map(tool => (
              <Button variant="unstyled" key={tool} type="button" aria-label={"Use favorite " + tool} title={tool} onClick={() => choose(tool)}>
                <LineToolIcon tool={tool} />
              </Button>
            ))}
          </div>
        )}
        {open && groups.map(({ title, tools }) => (
          <div key={title} className="line-tool-group" role="group" aria-label={title}>
            <div className="line-tool-heading">{title}</div>
            {tools.map(tool => {
              const favorite = favorites.includes(tool);
              const key = LINE_SHORTCUTS[tool];
              return (
                <div key={tool} className="line-tool-row">
                  <Button variant="unstyled"
                    type="button"
                    className="line-tool-option"
                    aria-label={tool}
                    aria-keyshortcuts={key && "Alt+" + key}
                    aria-current={selected === tool}
                    onClick={() => choose(tool)}
                  >
                    <LineToolIcon tool={tool} />
                    {tool}
                    {key && <kbd>Alt + {key.replace("+", " + ")}</kbd>}
                    {!shapes && selected === tool && <Check className="line-tool-check" strokeWidth={2.5} aria-hidden />}
                  </Button>
                  {isShapeTool(tool) && (
                    <Button variant="unstyled" type="button" className="shape-help"
                      aria-label={"How to use " + tool} aria-expanded={help === tool}
                      title={shapeHelp[tool]} onClick={() => setHelp(help === tool ? undefined : tool)}>
                      <CircleHelp size={16} aria-hidden />
                    </Button>
                  )}
                  <Button variant="unstyled"
                    type="button"
                    className="line-tool-star"
                    aria-label={"Favorite " + tool}
                    title={favorite ? "Remove from favorites" : "Add to favorites"}
                    aria-pressed={favorite}
                    disabled={!favoriteTools.ready}
                    onClick={() => favoriteTools.toggle(tool)}
                  >
                    <Star size={16} strokeWidth={1.5} fill={favorite ? "currentColor" : "none"} />
                  </Button>
                  {help && help === tool && <p className="shape-instructions">{shapeHelp[help]}</p>}
                </div>
              );
            })}
          </div>
        ))}
      </div>
    </>
  );
}
