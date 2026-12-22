import type { ChartDrawing } from "../types/chartDrawings";
import { DRAWING_BLUE } from "../constants/chartDrawings";

type Point = { x: number; y: number };
export const MIN_MARKER_SIZE = 16;
export const MAX_MARKER_SIZE = 640;

function clampSize(size: number) {
  return Math.max(MIN_MARKER_SIZE, Math.min(MAX_MARKER_SIZE, Math.round(size)));
}

export function markerSize(drawing: ChartDrawing) {
  const size = drawing.style?.markerSize;
  return typeof size === "number" && Number.isFinite(size)
    ? clampSize(size) : drawing.marker === "Stickers" ? 48 : 32;
}

// Clockwise from the top left. Opposite corners share a resize cursor.
const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const;

export function hitMarker(drawing: ChartDrawing, center: Point, x: number, y: number, selected: boolean) {
  const radius = markerSize(drawing) / 2;
  const dx = x - center.x;
  const dy = y - center.y;
  if (!selected) return Math.hypot(dx, dy) <= radius ? -1 : null;
  if (!drawing.locked) {
    const hitRadius = Math.min(10, radius * 0.75);
    const corner = corners.findIndex(([sx, sy]) => Math.hypot(dx - sx * radius, dy - sy * radius) <= hitRadius);
    if (corner >= 0) return corner;
  }
  return Math.max(Math.abs(dx), Math.abs(dy)) <= radius ? -1 : null;
}

export function resizeMarker(drawing: ChartDrawing, center: Point, corner: number, dx: number, dy: number) {
  const [sx, sy] = corners[corner];
  const start = markerSize(drawing);
  // Project onto the corner diagonal, leaving the opposite corner fixed.
  const size = clampSize(start + (sx * dx + sy * dy) / 2);
  const shift = (size - start) / 2;
  return { x: center.x + sx * shift, y: center.y + sy * shift, size };
}

function drawGlyph(ctx: CanvasRenderingContext2D, drawing: ChartDrawing, size: number, font: string, image?: HTMLImageElement) {
  const text = drawing.text ?? "";
  const extent = size * (drawing.marker === "Stickers" ? 0.6 : 0.9);
  // Don't flash the system glyph while loading a saved marker.
  if (image && (!image.src || !image.complete)) return;
  if (image?.naturalWidth) {
    ctx.drawImage(image, -extent / 2, -extent / 2, extent, extent);
    return;
  }
  const family = drawing.marker === "Icons"
    ? '"Segoe UI Symbol", "Apple Symbols", ' : '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", ';
  ctx.font = size + "px " + family + font;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  // Fit the visible glyph, including the different bearings of native emoji fonts.
  const { actualBoundingBoxLeft: left, actualBoundingBoxRight: right,
    actualBoundingBoxAscent: top, actualBoundingBoxDescent: bottom } = ctx.measureText(text);
  const scale = extent / Math.max(left + right, top + bottom, 1);
  ctx.scale(scale, scale);
  ctx.fillText(text, (left - right) / 2, (top - bottom) / 2);
}

export function drawMarker(ctx: CanvasRenderingContext2D, drawing: ChartDrawing, { x, y }: Point,
  font: string, background: string, image?: HTMLImageElement) {
  const size = markerSize(drawing);
  const radius = size / 2;
  const sticker = drawing.marker === "Stickers";
  ctx.save();
  if (sticker) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, radius * 15 / 16, 0, 2 * Math.PI);
    ctx.fillStyle = "#fff1bb";
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = size / 16;
    ctx.shadowColor = "#14203945";
    ctx.shadowBlur = 5;
    ctx.shadowOffsetY = 2;
    ctx.fill();
    ctx.shadowColor = "transparent";
    ctx.stroke();
    ctx.restore();
  }
  ctx.save();
  ctx.translate(x, y);
  drawGlyph(ctx, drawing, size, font, image);
  ctx.restore();

  if (drawing.selected || drawing.activeAnchor !== undefined) {
    ctx.strokeStyle = DRAWING_BLUE;
    ctx.lineWidth = drawing.selected ? 2 : 1;
    ctx.strokeRect(x - radius, y - radius, size, size);
    if (drawing.selected && !drawing.locked) {
      ctx.fillStyle = background;
      corners.forEach(([sx, sy], index) => {
        ctx.beginPath();
        ctx.arc(x + sx * radius, y + sy * radius, drawing.activeAnchor === index ? 6 : 5, 0, 2 * Math.PI);
        ctx.fill();
        ctx.stroke();
      });
    }
  }
  ctx.restore();
}
