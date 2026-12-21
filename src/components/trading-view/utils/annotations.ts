import type { AnnotationTool } from "../constants/chartDrawings";
import type { ChartDrawing } from "../types/chartDrawings";
import type { LineLayout } from "./lineDrawings";

export function annotationLink(tool: string, value: string) {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password || url.port) return;
    const host = url.hostname;
    if (tool === "Post" && /^(www\.|mobile\.)?(x|twitter)\.com$/.test(host)
      && /^\/(?:\w+|i\/web)\/status\/\d+\/?$/.test(url.pathname)) return url.origin + url.pathname;
    if (tool === "Idea" && /^([a-z]+\.)?tradingview\.com$/.test(host)
      && /^\/chart\/[^/]+\/[^/]+\/?$/.test(url.pathname)) return url.origin + url.pathname;
  } catch {
    return;
  }
}

export function localImage(src?: string) {
  return typeof src === "string" && src.length <= 600000 && /^data:image\/(png|jpeg|webp);base64,/.test(src);
}

export function isInlineText(tool: string) {
  return tool === "Text" || tool === "Note";
}

export function isInlineAnnotation(tool: string) {
  return isInlineText(tool) || tool === "Table";
}

export function hasInlineContent(drawing: ChartDrawing) {
  return drawing.tool === "Table"
    ? !!drawing.cells?.[0]?.length
    : !!drawing.text?.trim();
}

export function resizeTable(cells: string[][], rows: number, columns: number) {
  return Array.from({ length: rows }, (_, i) =>
    Array.from({ length: columns }, (_, j) => cells[i]?.[j] ?? ""));
}

export type TableBox = NonNullable<LineLayout["annotation"]>;
export type TableCorner = "nw" | "ne" | "sw" | "se";

export function tableStyle(drawing: ChartDrawing, dark: boolean) {
  return {
    color: drawing.style?.color ?? (dark ? "#474e5b" : "#dbdbdb"),
    tableBackground: drawing.style?.tableBackground ?? (dark ? "#131a25" : "#ffffff"),
  };
}

export function resizeTableBox(box: TableBox, corner: TableCorner | "move", dx: number, dy: number,
  pane: { width: number; height: number }, columns: number, rows: number): TableBox {
  const { x, y, w, h } = box;
  const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, Math.round(n)));
  if (corner === "move") {
    return { x: clamp(x + dx, 7, pane.width - w - 7), y: clamp(y + dy, 7, pane.height - h - 7), w, h };
  }
  // Only the two edges meeting the grabbed corner move.
  const minWidth = Math.min(w, columns * 42);
  const minHeight = Math.min(h, rows * 20);
  const left = corner.endsWith("w") ? clamp(x + dx, 7, x + w - minWidth) : x;
  const top = corner.startsWith("n") ? clamp(y + dy, 7, y + h - minHeight) : y;
  const right = corner.endsWith("e") ? clamp(x + w + dx, x + minWidth, pane.width - 7) : x + w;
  const bottom = corner.startsWith("s") ? clamp(y + h + dy, y + minHeight, pane.height - 7) : y + h;
  return { x: left, y: top, w: right - left, h: bottom - top };
}

export function tableCellAt(cells: string[][], box: LineLayout["annotation"], x: number, y: number) {
  if (!box) return 0;
  const columnCount = cells[0].length;
  const column = Math.max(0, Math.min(columnCount - 1, Math.floor((x - box.x) * columnCount / box.w)));
  const row = Math.max(0, Math.min(cells.length - 1, Math.floor((y - box.y) * cells.length / box.h)));
  return row * columnCount + column;
}

export const textSizes = [10, 12, 14, 16, 18, 20, 24, 28, 32, 40, 48] as const;

export function chartTextStyle(drawing: ChartDrawing, dark: boolean) {
  const style = drawing.style;
  return {
    textColor: style?.textColor ?? (drawing.tool === "Table" ? undefined : style?.color) ?? (dark ? "#e5e7eb" : "#2d2d2d"),
    textSize: style?.textSize ?? (drawing.tool === "Table" ? 14 : 20),
  };
}

export function validAnnotation(drawing: ChartDrawing) {
  if (drawing.screenAnchor !== undefined) {
    const a = drawing.screenAnchor;
    if (!isInlineAnnotation(drawing.tool) || !a || ![a.x, a.y].every(n => Number.isFinite(n) && n >= 0 && n <= 1)) return false;
  }
  if (drawing.text !== undefined && typeof drawing.text !== "string") return false;
  if (drawing.tool === "Image") return localImage(drawing.image)
    && (drawing.imageWidth === undefined || (Number.isFinite(drawing.imageWidth) && drawing.imageWidth > 0));
  if (drawing.tool === "Idea" || drawing.tool === "Post") return !!annotationLink(drawing.tool, drawing.url ?? "");
  if (drawing.tool === "Table") {
    const dimensions = drawing.tableCellSize;
    if (dimensions !== undefined && (!dimensions || ![dimensions.width, dimensions.height].every(n => Number.isFinite(n) && n > 0))) return false;
    const cells = drawing.cells;
    return Array.isArray(cells) && cells.length > 0 && cells.length <= 10 && cells.every(row =>
      Array.isArray(row) && row.length > 0 && row.length <= 6 && row.length === cells[0].length &&
      row.every(cell => typeof cell === "string"));
  }
  return true;
}

export function drawAnnotation(ctx: CanvasRenderingContext2D, tool: AnnotationTool, drawing: ChartDrawing,
  layout: LineLayout, font: string, background: string, price: string, image?: HTMLImageElement) {
  const { handles: [a, b], color, pane } = layout;
  if (!a) return;
  const p = b ?? a;
  const ink = drawing.style?.textColor ?? color;
  const inline = isInlineText(tool);
  const size = drawing.style?.textSize ?? (inline ? 20 : 14);
  const line = size + 6;
  const text = (inline ? drawing.text : drawing.text?.trim()) ?? "";
  const selected = drawing.selected || drawing.activeAnchor !== undefined || drawing.id < 0;
  const pin = tool === "Pin" || tool === "Signpost" || tool === "Flag mark";
  const link = tool === "Post" || tool === "Idea";
  ctx.save();
  ctx.font = "500 " + size + "px " + font;
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineJoin = "round";
  const widthOf = (s: string) => ctx.measureText(s).width;
  const box = (x: number, y: number, width: number, height: number, radius: number, fill: string) => {
    ctx.beginPath();
    ctx.roundRect(x, y, width, height, radius);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.stroke();
  };
  const bounds = (x: number, y: number, w: number, h: number) => {
    layout.annotation = { x, y, w, h };
    if (selected) {
      ctx.save();
      ctx.setLineDash([3, 3]);
      ctx.strokeRect(x - 3, y - 3, w + 6, h + 6);
      ctx.restore();
    }
  };
  const dot = (x: number, y: number, r: number, fill: string) => {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = fill;
    ctx.fill();
  };
  if (b) {
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    dot(a.x, a.y, 4, color);
  }
  if (tool === "Image" && image?.naturalWidth) {
    const aspect = image.naturalWidth / image.naturalHeight;
    const width = Math.min(drawing.imageWidth ?? 180, pane.width, pane.height * 0.75 * aspect);
    const height = width / aspect;
    const x = p.x + width > pane.width && p.x <= pane.width ? p.x - width : p.x;
    const y = p.y + height > pane.height && p.y <= pane.height ? Math.max(0, p.y - height) : p.y;
    ctx.drawImage(image, x, y, width, height);
    bounds(x, y, width, height);
  } else if (tool === "Table" && drawing.cells) {
    const rows = drawing.cells;
    const columns = rows[0].length;
    const w = Math.max(1, Math.min(pane.width - 14, Math.round((drawing.tableCellSize?.width ?? 120) * columns)));
    const h = Math.max(1, Math.min(pane.height - 14, Math.round((drawing.tableCellSize?.height ?? Math.max(31, size + 8)) * rows.length)));
    const x = a.x >= 0 && a.x <= pane.width ? Math.max(7, Math.min(Math.round(a.x), pane.width - w - 7)) : Math.round(a.x);
    const y = a.y >= 0 && a.y <= pane.height ? Math.max(7, Math.min(Math.round(a.y), pane.height - h - 7)) : Math.round(a.y);
    layout.annotation = { x, y, w, h };
    if (!drawing.editingText) {
      const cellWidth = w / columns, cellHeight = h / rows.length;
      ctx.fillStyle = drawing.style?.tableBackground ?? background;
      ctx.fillRect(x, y, w, h);
      ctx.strokeStyle = drawing.style?.color ?? "#dbdbdb";
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let j = 0; j <= columns; j++) {
        const left = x + Math.round(j * cellWidth) + .5;
        ctx.moveTo(left, y);
        ctx.lineTo(left, y + h + 1);
      }
      for (let i = 0; i <= rows.length; i++) {
        const top = y + Math.round(i * cellHeight) + .5;
        ctx.moveTo(x, top);
        ctx.lineTo(x + w + 1, top);
      }
      ctx.stroke();
      ctx.fillStyle = ink;
      ctx.font = "500 " + Math.min(size, Math.max(1, cellHeight - 4)) + "px " + font;
      rows.forEach((row, i) => row.forEach((value, j) => {
        ctx.fillText(value, x + j * cellWidth + 9, y + (i + .5) * cellHeight, Math.max(1, cellWidth - 18));
      }));
    }
    ctx.restore();
    return;
  } else if (pin) {
    const x = a.x, y = a.y;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x, y - 29);
    ctx.stroke();
    if (tool === "Flag mark") {
      ctx.beginPath();
      ctx.moveTo(x, y - 33);
      ctx.lineTo(x + 26, y - 33);
      ctx.lineTo(x + 20, y - 25);
      ctx.lineTo(x + 26, y - 17);
      ctx.lineTo(x, y - 17);
      ctx.fill();
    } else {
      if (tool === "Pin") {
        ctx.beginPath();
        ctx.moveTo(x - 9, y - 15);
        ctx.lineTo(x, y);
        ctx.lineTo(x + 9, y - 15);
        ctx.fill();
      }
      dot(x, y - 21, 11, color);
      if (tool === "Pin") dot(x, y - 21, 4, "#fff");
      else {
        ctx.fillStyle = "#fff";
        ctx.textAlign = "center";
        ctx.fillText("\u2605", x, y - 21, 16);
        ctx.textAlign = "left";
      }
    }
    const gap = tool === "Flag mark" ? 31 : 16;
    const caption = text && (tool !== "Pin" || selected) ? text : "";
    const w = Math.min(widthOf(caption), 220);
    if (caption) {
      box(x + gap, y - 34, w + 14, 26, 4, background);
      ctx.fillStyle = ink;
      ctx.fillText(caption, x + gap + 7, y - 21, w);
    }
    bounds(x - 11, y - 34, gap + 11 + (caption ? w + 14 : 0), 34);
  } else {
    const lines: string[] = [];
    const heading = tool === "Price note" || tool === "Price label" ? price :
      link ? (tool === "Post" ? "X post" : "TradingView idea") + "  \u2197" : "";
    if (heading) lines.push(heading);
    const max = Math.max(90, Math.min(310, pane.width - 24));
    for (const row of (text || (link ? drawing.url?.split("/").filter(Boolean).at(-1) : "") || (heading ? "" : tool)).split("\n")) {
      let part = "";
      for (const ch of row) {
        if (widthOf(part + ch) > max) {
          lines.push(part);
          part = "";
        }
        part += ch;
      }
      if (part || !heading) lines.push(part);
    }
    if (inline) {
      const note = tool === "Note";
      const w = Math.ceil(Math.max(8, ...lines.map(widthOf))) + 8;
      const h = lines.length * line + 4;
      // The second point stays on the bottom edge as a note grows.
      const left = note ? p.x - w / 2 : p.x;
      const top = note ? p.y - h : p.y;
      const x = p.x >= 0 && p.x <= pane.width ? Math.max(0, Math.min(left, pane.width - w)) : left;
      const y = p.y >= 0 && p.y <= pane.height ? Math.max(0, Math.min(top, pane.height - h)) : top;
      layout.annotation = { x, y, w, h };
      if (note) {
        ctx.fillStyle = background;
        ctx.fillRect(x, y, w, h);
      }
      if (!drawing.editingText) {
        ctx.fillStyle = ink;
        lines.forEach((s, i) => ctx.fillText(s, x + 4, y + 2 + line * (i + .5)));
        if (selected || note) {
          ctx.strokeStyle = selected ? "#2962ff" : color;
          ctx.lineWidth = selected ? 2 : 1;
          const inset = ctx.lineWidth / 2;
          ctx.strokeRect(Math.round(x) + inset, Math.round(y) + inset, w - ctx.lineWidth, h - ctx.lineWidth);
        }
      }
      ctx.restore();
      return;
    }
    const pad = 8;
    const w = Math.max(8, ...lines.map(widthOf)) + 2 * pad, h = lines.length * line + 12;
    const x = p.x - (tool === "Price label" ? -8 : w / 2);
    const y = p.y - h - 6;
    const solid = tool === "Callout" || tool === "Price label" || tool === "Comment";
    box(x, y, w, h, tool === "Comment" ? h / 2 : 5, solid ? color : background);
    if (tool === "Callout" || tool === "Price label") {
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(Math.max(x + 2, p.x - 6), y + h - 2);
      ctx.lineTo(Math.max(x + 12, p.x + 6), y + h - 2);
      ctx.fill();
    }
    ctx.fillStyle = solid ? "#fff" : ink;
    lines.forEach((s, i) => ctx.fillText(s, x + pad, y + pad * .75 + line * (i + .5)));
    bounds(x, y, w, h);
  }
  if (selected && !drawing.locked) {
    for (const point of layout.handles) {
      dot(point.x, point.y, 5, background);
      ctx.stroke();
    }
  }
  ctx.restore();
}
