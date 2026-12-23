import type {
  IChartApi,
  IPrimitivePaneView,
  ISeriesPrimitiveAxisView,
  ISeriesApi,
} from "lightweight-charts";
import { drawAnnotation, localImage } from "./annotations";
import { drawMarker, hitMarker } from "./markerDrawing";
import { loadMarkerArtwork } from "./markerArtwork";
import { drawMeasurement, measurementRows, type MeasurementFormat } from "./measurement";
import { timeCoordinate } from "./priceTimeline";
import { fibPrices } from "./fibGannDrawings";
import { defaultDrawingColor, DRAWING_BLUE, isAnnotationTool, isFreehand, isEditorTool, isPositionTool, POSITION_COLORS } from "../constants/chartDrawings";
import { drawBands, drawLineTool, hitLine, layoutLineTool, maskDrawingGrid, nearSegment, type LineLayout } from "./lineDrawings";
import { createCandleIndex } from "./projectionData";
import { createRegressionCache } from "./regression";
import type { ChartDrawing, DrawingPoint } from "../types/chartDrawings";

function drawingColor(drawing: ChartDrawing) {
  if (drawing.tool === "Measure") return DRAWING_BLUE;
  return drawing.style?.color ?? defaultDrawingColor(drawing.tool);
}

function drawingPrices(drawing: ChartDrawing) {
  const { points, tool } = drawing;
  if (drawing.marker) return [];
  if (drawing.tool === "Table" || drawing.screenAnchor || drawing.style?.showCoordinates === false) return [];
  if (tool === "Ghost Feed" || tool === "Vertical Line" || tool === "Regression Trend" || tool === "Date Range"
    || tool === "Fixed Range Volume Profile" || tool === "Anchored VWAP" || tool === "Bars Pattern") return [];
  if (isEditorTool(tool) && !isPositionTool(tool) && !drawing.selected && drawing.id >= 0 && drawing.activeAnchor === undefined
    && tool !== "Horizontal Ray" && tool !== "Horizontal Line" && tool !== "Cross Line") return [];
  if (tool === "Fib Retracement" || tool === "Trend-Based Fib Extension") {
    return fibPrices(tool, points, drawing.style);
  }
  if (tool === "Fib Time Zone" || tool === "Trend-Based Fib Time" || tool === "Cyclic Lines") return [];

  const anchors = isFreehand(tool) && points.length > 1 ? [points[0], points[points.length - 1]] : points;
  return anchors.map(({ price }, index) => ({
    price,
    color: isPositionTool(tool)
      ? [POSITION_COLORS[0], drawing.style?.targetColor ?? POSITION_COLORS[1], drawing.style?.stopColor ?? POSITION_COLORS[2]][index]
      : drawingColor(drawing),
    precision: drawing.position?.precision,
  }));
}

export function moveDrawingAnchor(drawing: ChartDrawing, index: number, point: DrawingPoint) {
  if (drawing.tool === "Rectangle" && index >= 2) {
    // The four edge grips and two secondary corners share two stored anchors.
    const [a, b] = drawing.points;
    const column = { time: point.time, barOffset: point.barOffset };
    const first = { ...a }, last = { ...b };
    if (index === 2 || index === 4) first.price = point.price;
    if (index === 3 || index === 6) last.price = point.price;
    if (index === 2 || index === 5) Object.assign(last, column);
    if (index === 3 || index === 7) Object.assign(first, column);
    return { ...drawing, points: [first, last] };
  }
  if (drawing.tool === "Time Cycles") {
    const points = drawing.points.map((anchor, i) => i === index ? point : { ...anchor, price: point.price });
    return { ...drawing, points };
  }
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
  const x = timeCoordinate(chart, point.time);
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
  measurementFormat: MeasurementFormat,
  positionEditor: (bounds: NonNullable<LineLayout["annotation"]>, left: number) => void,
) {
  const { fontFamily } = chart.options().layout;
  let drawings: ChartDrawing[] = [];
  let axisViews: ISeriesPrimitiveAxisView[] = [];

  let timeViews: ISeriesPrimitiveAxisView[] = [];
  const candles = createCandleIndex();
  const layouts = new Map<number, LineLayout>();
  const images = new Map<string, HTMLImageElement>();
  const markerImages = new Map<string, HTMLImageElement | undefined>();
  const textWidths = new Map<number, number>();
  const regression = createRegressionCache(chart, series);
  const axisHighlight = (axis: "x" | "y"): IPrimitivePaneView => ({
    zOrder: () => "bottom",
    renderer: () => ({
      draw(target) {
        const selected = drawings.find(d => d.tool === "Measure")
          ?? drawings.find(d => (d.selected || (d.id < 0 && d.tool === "Ghost Feed")) && d.style?.showCoordinates !== false);
        if (!selected || selected.points.length < 2) return;
        // The temporary ruler has no editor layout. Project its anchors on every pan and zoom.
        const measuring = selected.tool === "Measure";
        const layout = layouts.get(selected.id);
        const handles = measuring
          ? selected.points.map(point => projectDrawingPoint(chart, series, point)).filter(p => p !== null)
          : layout?.handles;
        if (!handles?.length || (measuring && handles.length !== 2)) return;
        const values = handles.map(p => p[axis]);
        const start = Math.min(...values);
        const length = Math.max(...values) - start;
        target.useMediaCoordinateSpace(({ context, mediaSize }) => {
          context.save();
          context.globalAlpha = measuring ? 0.25 : 0.22;
          context.fillStyle = layout?.color ?? DRAWING_BLUE;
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
  // The normal background pass runs after the grid and before the candles.
  const background: IPrimitivePaneView = {
    zOrder: () => "normal",
    renderer: () => ({
      draw() {},
      drawBackground(target) {
        target.useMediaCoordinateSpace(({ context, mediaSize }) => {
          layouts.clear();
          for (const drawing of drawings) {
            if (drawing.tool === "Measure" && drawing.points.length === 2) {
              const [a, b] = drawing.points.map(point => projectDrawingPoint(chart, series, point));
              if (a && b) {
                context.fillStyle = backgroundColor;
                context.fillRect(a.x, a.y, b.x - a.x, b.y - a.y);
              }
              continue;
            }
            if (!isEditorTool(drawing.tool)) continue;
            const fixed = drawing.screenAnchor;
            // Pin only the label. A note's first point follows its candle.
            const points = drawing.points.map((point, index) => fixed && index === drawing.points.length - 1
              ? { x: fixed.x * mediaSize.width, y: fixed.y * mediaSize.height }
              : projectDrawingPoint(chart, series, point));
            if (points.some(p => !p)) continue;
            const layout = layoutLineTool(drawing, points.filter(p => p !== null), mediaSize, chart, series, regression, candles, intervalSeconds);
            layouts.set(drawing.id, layout);
            maskDrawingGrid(context, drawing, layout, backgroundColor);
          }
          // Mask every region first so overlapping tools and position progress retain their tints.
          for (const layout of layouts.values()) drawBands(context, layout);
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
              if (!layout) continue;
              if (isAnnotationTool(drawing.tool)) {
                drawAnnotation(context, drawing.tool, drawing, layout, fontFamily, backgroundColor,
                  series.priceFormatter().format(drawing.points[0].price), drawing.image ? images.get(drawing.image) : undefined);
                if (layout.annotation && (drawing.editingText || (drawing.selected && drawing.tool === "Table"))) {
                  positionEditor(layout.annotation, chart.priceScale("left").width());
                }
              } else drawLineTool(context, drawing, layout, backgroundColor, fontFamily);
              continue;
            }
            const points = drawing.points.map((point) => projectDrawingPoint(chart, series, point));

            if (points.some((point) => point === null)) continue;
            context.strokeStyle = drawingColor(drawing);
            context.fillStyle = drawingColor(drawing);
            const projected = points.filter((point) => point !== null);
            if (drawing.tool === "Measure" && projected.length === 2) {
              const [a, b] = projected;
              const [first, last] = drawing.points;
              const bars = Math.round((b.x - a.x) / chart.timeScale().options().barSpacing);
              const rows = measurementRows(first, last, bars, intervalSeconds, measurementFormat,
                value => series.priceFormatter().format(value), candles.volumeBetween(first, last));
              drawMeasurement(context, a, b, rows, chart.paneSize(), last.price < first.price);
              continue;
            }
            if (drawing.marker && drawing.text && projected[0]) {
              drawMarker(context, drawing, projected[0], fontFamily, backgroundColor,
                drawing.marker === "Icons" ? undefined : markerImages.get(drawing.text));
              continue;
            }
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
    const sources = new Set(drawings.map(d => d.image).filter((src): src is string => !!src));
    for (const src of images.keys()) if (!sources.has(src)) images.delete(src);
    for (const src of sources) {
      if (images.has(src) || !localImage(src)) continue;
      const image = new Image();
      image.onload = () => requestUpdate?.();
      images.set(src, image);
      image.src = src;
    }
    const markers = new Set<string>();
    const labels = new Map<number, { color: string; precision?: number }>();
    for (const drawing of drawings) {
      if (drawing.marker && drawing.marker !== "Icons" && drawing.text) markers.add(drawing.text);
      for (const label of drawingPrices(drawing)) labels.set(label.price, label);
    }
    for (const text of markerImages.keys()) if (!markers.has(text)) markerImages.delete(text);
    for (const text of markers) {
      if (markerImages.has(text)) continue;
      const image = new Image();
      markerImages.set(text, image);
      image.onload = () => requestUpdate?.();
      image.onerror = () => requestUpdate?.();
      loadMarkerArtwork().then(artwork => {
        if (markerImages.get(text) !== image) return;
        const url = artwork.get(text);
        if (url) image.src = url;
        else {
          markerImages.set(text, undefined);
          requestUpdate?.();
        }
      });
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
      if (drawing.tool === "Table" || drawing.screenAnchor || drawing.style?.showCoordinates === false) return [];
      if (drawing.tool !== "Vertical Line" && drawing.tool !== "Cross Line" && drawing.tool !== "Measure"
        && !(drawing.selected && isEditorTool(drawing.tool) && drawing.tool !== "Horizontal Line")) return [];
      if (drawing.tool === "Price Range" || drawing.tool === "Ghost Feed") return [];
      const points = isPositionTool(drawing.tool) ? drawing.points.slice(0, 2)
        : isFreehand(drawing.tool) ? [drawing.points[0], drawing.points.at(-1)!] : drawing.points;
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
        if (drawing.id < 0 || drawing.tool === "Measure") return false;
        const layout = layouts.get(drawing.id);
        if (layout) return hitLine(layout, x, y) !== null;
        const points = drawing.points.map(point => projectDrawingPoint(chart, series, point));
        const [start, end] = points;
        if (!start || isEditorTool(drawing.tool)) return false;
        if (drawing.marker) return hitMarker(drawing, start, x, y, !!drawing.selected) !== null;
        if (drawing.text) return x >= start.x - 4 && x <= start.x + (textWidths.get(drawing.id) ?? 0) + 4
          && y >= start.y - 15 && y <= start.y + 5;
        if (!end) return Math.hypot(x - start.x, y - start.y) <= 8;
        return points.some((point, i) => {
          const previous = points[i - 1];
          return point && previous && nearSegment(previous, point, x, y);
        });
      });
    },
    annotationBounds(id: number) {
      return layouts.get(id)?.annotation;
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
  const [start] = points;
  if (!start) return;

  if (drawing.text) {
    context.fillText(drawing.text, start.x, start.y);
  } else if (points.length === 1) {
    context.beginPath();
    context.arc(start.x, start.y, 3, 0, 2 * Math.PI);
    context.fill();
  } else {
    context.beginPath();
    context.moveTo(start.x, start.y);
    for (const point of points.slice(1)) context.lineTo(point.x, point.y);
    context.stroke();
  }
}
