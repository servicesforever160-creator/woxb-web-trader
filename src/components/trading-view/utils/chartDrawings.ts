import type {
  IChartApi,
  IPrimitivePaneView,
  ISeriesPrimitiveAxisView,
  ISeriesApi,
} from "lightweight-charts";
import { DRAWING_BLUE, FIB_LEVELS, isEditorTool, isPositionTool, POSITION_COLORS } from "../constants/chartDrawings";
import { drawBands, drawLineTool, hitLine, layoutLineTool, nearSegment, type LineLayout } from "./lineDrawings";
import { createCandleIndex } from "./projectionData";
import { createRegressionCache } from "./regression";
import type { ChartDrawing, DrawingPoint } from "../types/chartDrawings";

function drawingColor(drawing: ChartDrawing) {
  if (drawing.tool === "Measure" && drawing.points.length >= 2) {
    return drawing.points[1].price < drawing.points[0].price ? "#f23645" : DRAWING_BLUE;
  }
  return drawing.style?.color ?? DRAWING_BLUE;
}

function drawingPrices(drawing: ChartDrawing) {
  const { points, tool } = drawing;
  if (drawing.style?.showCoordinates === false) return [];
  if (tool === "Ghost Feed" || tool === "Vertical Line" || tool === "Regression Trend" || tool === "Date Range"
    || tool === "Fixed Range Volume Profile" || tool === "Anchored VWAP" || tool === "Bars Pattern") return [];
  if (isEditorTool(tool) && !isPositionTool(tool) && !drawing.selected && drawing.id >= 0 && drawing.activeAnchor === undefined
    && tool !== "Horizontal Ray" && tool !== "Horizontal Line" && tool !== "Cross Line") return [];
  if (tool === "Fib Retracement" && points.length === 2) {
    const [first, last] = points;
    return FIB_LEVELS.map(({ level, color }) => ({
      price: last.price + (first.price - last.price) * level,
      color,
    }));
  }

  const anchors = tool === "Brush" && points.length > 1 ? [points[0], points[points.length - 1]] : points;
  return anchors.map(({ price }, index) => ({
    price,
    color: isPositionTool(tool)
      ? [POSITION_COLORS[0], drawing.style?.targetColor ?? POSITION_COLORS[1], drawing.style?.stopColor ?? POSITION_COLORS[2]][index]
      : drawingColor(drawing),
    precision: drawing.position?.precision,
  }));
}

export function moveDrawingAnchor(drawing: ChartDrawing, index: number, point: DrawingPoint) {
  if (isPositionTool(drawing.tool)) {
    const points = drawing.points.map((anchor, i) => {
      if (index === 3 && i > 0) return { ...anchor, time: point.time, barOffset: point.barOffset };
      if (index !== i) return anchor;
      return i === 0 ? point : { ...anchor, price: point.price };
    });
    const [entry, target, stop] = points;
    const direction = drawing.tool === "Long Position" ? 1 : -1;
    const tick = 10 ** -(drawing.position?.precision ?? 5);
    if ((entry.price - stop.price) * direction < tick * 0.999 || (target.price - entry.price) * direction < tick * 0.999
      || Math.min(entry.price, stop.price, target.price) <= 0) return drawing;
    return { ...drawing, points };
  }
  return { ...drawing, points: drawing.points.map((anchor, i) => i === index ? point : anchor) };
}

export function projectDrawingPoint(
  chart: IChartApi,
  series: ISeriesApi<"Candlestick">,
  point: DrawingPoint,
) {
  const scale = chart.timeScale();
  const x = scale.timeToCoordinate(point.time);
  const y = series.priceToCoordinate(point.price);

  return x === null || y === null
    ? null
    : { x: x + point.barOffset * scale.options().barSpacing, y };
}

const timeFormat = new Intl.DateTimeFormat("en-GB", {
  weekday: "short", day: "2-digit", month: "short", year: "2-digit",
  hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "UTC",
});

function formatTime(point: DrawingPoint, intervalSeconds: number) {
  const date = new Date((Number(point.time) + Math.round(point.barOffset) * intervalSeconds) * 1000);
  return timeFormat.format(date).replaceAll(",", "").replace(/ (\d\d) (\d\d:\d\d)$/, " '$1  $2");
}

export function createDrawingLayer(
  chart: IChartApi, series: ISeriesApi<"Candlestick">, intervalSeconds: number, backgroundColor: string,
) {
  const { fontFamily } = chart.options().layout;
  let drawings: ChartDrawing[] = [];
  let axisViews: ISeriesPrimitiveAxisView[] = [];

  let timeViews: ISeriesPrimitiveAxisView[] = [];
  const candles = createCandleIndex();
  const layouts = new Map<number, LineLayout>();
  const textWidths = new Map<number, number>();
  const regression = createRegressionCache(chart, series);
  const axisHighlight = (axis: "x" | "y"): IPrimitivePaneView => ({
    zOrder: () => "bottom",
    renderer: () => ({
      draw(target) {
        const selected = drawings.find(d => (d.selected || (d.id < 0 && d.tool === "Ghost Feed")) && d.style?.showCoordinates !== false);
        if (!selected || selected.points.length < 2) return;
        const layout = layouts.get(selected.id);
        if (!layout) return;
        const values = layout.handles.map(p => p[axis]);
        const start = Math.min(...values);
        const length = Math.max(...values) - start;
        target.useMediaCoordinateSpace(({ context, mediaSize }) => {
          context.save();
          context.globalAlpha = 0.22;
          context.fillStyle = layout.color;
          if (axis === "x") context.fillRect(start, 0, length, mediaSize.height);
          else context.fillRect(0, start, mediaSize.width, length);
          context.restore();
        });
      },
    }),
  });
  const timeHighlights = [axisHighlight("x")];
  const priceHighlights = [axisHighlight("y")];

  // Cache the geometry used for painting for subsequent pointer hit tests.
  // Tint the chart below the candles so the price bars retain their original colors.
  const background: IPrimitivePaneView = {
    zOrder: () => "bottom",
    renderer: () => ({
      draw(target) {
        target.useMediaCoordinateSpace(({ context, mediaSize }) => {
          layouts.clear();
          for (const drawing of drawings) {
            if (!isEditorTool(drawing.tool)) continue;
            const points = drawing.points.map(point => projectDrawingPoint(chart, series, point));
            if (points.some(p => !p)) continue;
            const layout = layoutLineTool(drawing, points.filter(p => p !== null), mediaSize, chart, series, regression, candles, intervalSeconds);
            layouts.set(drawing.id, layout);
            drawBands(context, layout);
          }
        });
      },
    }),
  };

  const view: IPrimitivePaneView = {
    zOrder: () => "top",
    renderer: () => ({
      draw(target) {
        target.useMediaCoordinateSpace(({ context }) => {
          context.lineWidth = 2;
          context.font = "12px " + fontFamily;
          textWidths.clear();

          for (const drawing of drawings) {
            if (isEditorTool(drawing.tool)) {
              const layout = layouts.get(drawing.id);
              if (layout) drawLineTool(context, drawing, layout, backgroundColor, fontFamily);
              continue;
            }
            const points = drawing.points.map((point) => projectDrawingPoint(chart, series, point));

            if (points.some((point) => point === null)) continue;
            context.strokeStyle = drawingColor(drawing);
            context.fillStyle = drawingColor(drawing);
            const projected = points.filter((point) => point !== null);
            if (drawing.text) textWidths.set(drawing.id, context.measureText(drawing.text).width);
            drawDrawing(context, drawing, projected);

            const anchor = drawing.activeAnchor === undefined ? null : points[drawing.activeAnchor];
            if (anchor) {
              context.beginPath();
              context.strokeStyle = DRAWING_BLUE;
              context.arc(anchor.x, anchor.y, 5, 0, 2 * Math.PI);
              context.stroke();
            }
          }
        });
      },
    }),
  };
  const views = [background, view];

  let requestUpdate: (() => void) | undefined;

  series.attachPrimitive({
    attached: (params) => { requestUpdate = params.requestUpdate; regression.attach(); },
    detached: () => { requestUpdate = undefined; regression.detach(); },
    paneViews: () => views,
    priceAxisViews: () => axisViews,
    timeAxisViews: () => timeViews,
    timeAxisPaneViews: () => timeHighlights,
    priceAxisPaneViews: () => priceHighlights,
  });

  function render(nextDrawings: ChartDrawing[]) {
    drawings = nextDrawings;
    const labels = new Map<number, { color: string; precision?: number }>();
    for (const drawing of drawings) {
      for (const label of drawingPrices(drawing)) labels.set(label.price, label);
    }
    axisViews = [...labels].map(([price, { color, precision }]) => ({
      coordinate: () => series.priceToCoordinate(price) ?? -1,
      text: () => precision === undefined ? series.priceFormatter().format(price)
        : price.toLocaleString("en-US", { minimumFractionDigits: precision, maximumFractionDigits: precision }),
      textColor: () => "#ffffff",
      backColor: () => color,
      visible: () => {
        const coordinate = series.priceToCoordinate(price);
        return coordinate !== null && coordinate >= 0 && coordinate <= chart.paneSize().height;
      },
    }));
    timeViews = drawings.flatMap(drawing => {
      if (drawing.style?.showCoordinates === false) return [];
      if (drawing.tool !== "Vertical Line" && drawing.tool !== "Cross Line"
        && !(drawing.selected && isEditorTool(drawing.tool) && drawing.tool !== "Horizontal Line")) return [];
      if (drawing.tool === "Price Range" || drawing.tool === "Ghost Feed") return [];
      const points = isPositionTool(drawing.tool) ? drawing.points.slice(0, 2) : drawing.points;
      const positions = points.map(point => () => projectDrawingPoint(chart, series, point)?.x ?? -1);
      return points.map((point, index) => {
        const coordinate = positions[index];
        const distance = (other: () => number) => Math.abs(other() - coordinate());
        return {
          coordinate,
          text: () => {
            const full = formatTime(point, intervalSeconds);
            const compact = positions.some((other, i) => i !== index && distance(other) < 150);
            return compact ? full.slice(-5) : full;
          },
          textColor: () => "#fff",
          backColor: () => drawingColor(drawing),
          visible: () => coordinate() >= 0 && coordinate() <= chart.paneSize().width
            && !positions.some((other, i) => i < index && other() >= 0 && other() <= chart.paneSize().width && distance(other) < 52),
        };
      });
    });
    requestUpdate?.();
  }

  return {
    render,
    candles,
    drawingAt(x: number, y: number) {
      return drawings.findLast(drawing => {
        if (drawing.id < 0) return false;
        const layout = layouts.get(drawing.id);
        if (layout) return hitLine(layout, x, y) !== null;
        const points = drawing.points.map(point => projectDrawingPoint(chart, series, point));
        const [start, end] = points;
        if (!start || isEditorTool(drawing.tool)) return false;
        if (drawing.text) return x >= start.x - 4 && x <= start.x + (textWidths.get(drawing.id) ?? 0) + 4
          && y >= start.y - 15 && y <= start.y + 5;
        if (!end) return Math.hypot(x - start.x, y - start.y) <= 8;
        if (drawing.tool === "Fib Retracement") return FIB_LEVELS.some(({ level }) => {
          const lineY = end.y + (start.y - end.y) * level;
          return nearSegment({ x: start.x, y: lineY }, { x: end.x, y: lineY }, x, y);
        });
        return points.some((point, i) => {
          const previous = points[i - 1];
          return point && previous && nearSegment(previous, point, x, y);
        });
      });
    },
    hitTest(id: number, x: number, y: number) {
      const layout = layouts.get(id);
      return layout ? hitLine(layout, x, y) : null;
    },
  };
}

type ScreenPoint = { x: number; y: number };

function drawDrawing(
  context: CanvasRenderingContext2D,
  drawing: ChartDrawing,
  points: ScreenPoint[],
) {
  const [start, end] = points;
  if (!start) return;

  const line = (from: ScreenPoint, to: ScreenPoint) => {
    context.beginPath();
    context.moveTo(from.x, from.y);
    context.lineTo(to.x, to.y);
    context.stroke();
  };

  if (drawing.text) {
    context.fillText(drawing.text, start.x, start.y);
  } else if (points.length === 1) {
    context.beginPath();
    context.arc(start.x, start.y, 3, 0, 2 * Math.PI);
    context.fill();
  } else if (drawing.tool === "Fib Retracement" && end) {
    for (const { level, color } of FIB_LEVELS) {
      context.strokeStyle = color;
      context.fillStyle = color;
      const y = end.y + (start.y - end.y) * level;
      line({ x: start.x, y }, { x: end.x, y });
      const [first, last] = drawing.points;
      const price = last.price + (first.price - last.price) * level;
      context.fillText(`${level} (${Number(price.toPrecision(7))})`, Math.max(start.x, end.x) + 4, y - 3);
    }
  } else {
    context.beginPath();
    context.moveTo(start.x, start.y);
    for (const point of points.slice(1)) context.lineTo(point.x, point.y);
    context.stroke();

    if (drawing.tool === "XABCD Pattern") {
      points.forEach((point, index) => context.fillText("XABCD"[index], point.x + 4, point.y - 4));
    }

    if (drawing.tool === "Measure" && end) {
      const [first, last] = drawing.points;
      const difference = last.price - first.price;
      const percent = first.price ? ` (${(difference / first.price * 100).toFixed(2)}%)` : "";
      const minutes = Math.abs(Number(last.time) - Number(first.time)) / 60;
      context.save();
      context.globalAlpha = 0.15;
      context.fillRect(start.x, start.y, end.x - start.x, end.y - start.y);
      context.restore();
      context.fillText(`${Number(difference.toPrecision(6))}${percent} · ${minutes}m`, end.x + 4, end.y - 4);
    }
  }
}
