import type { AutoscaleInfo, ISeriesPrimitiveAxisView, IChartApi, UTCTimestamp, IPrimitivePaneView, ISeriesApi } from "lightweight-charts";
import type { PendingTradeOrder, Trade, TradeProtectionLevel } from "@/src/services/api/trade/trade.types";
import { getBaseSymbol } from "@/src/terminal/market-watch/symbols.data";
import type { MarketQuotes } from "@/src/types/market";
import type { Theme } from "@/src/terminal/hooks/useTheme";
import type { Preferences } from "@/src/terminal/settings/preferences";
import { protectionEstimate } from "@/src/terminal/order-panel/protectionEstimate";
import { positionMark } from "@/src/terminal/positions/positionMark";
import { timeCoordinate } from "./priceTimeline";

type TradeLine = {
  tradeId: string;
  price: number;
  trade: Trade;
  key: string;
  color: string;
  level?: TradeProtectionLevel;
};

type ProtectionLine = TradeLine & { level: TradeProtectionLevel };

type PendingLine = Pick<TradeLine, "price" | "color" | "level" | "key"> & {
  order: PendingTradeOrder;
  lots: string;
  label: string;
};
type ChartLine = TradeLine | PendingLine;
type DraggableLine = ProtectionLine | PendingLine;

export type TradeLineDrag = {
  line: DraggableLine;
  pointerId: number;
  startY: number;
  offsetY: number;
  moved: boolean;
};

const BUY_COLOR = "#0789f9";
const protectionLevels = ["take_profit", "stop_loss"] as const;
const levelNames = { take_profit: "TP", stop_loss: "SL" };
const handleWidth = 29;
const handleStep = handleWidth + 4;

function levelColor(level: TradeProtectionLevel, dark: boolean) {
  return level === "take_profit" ? (dark ? "#00c4a6" : "#089981") : (dark ? "#ffab29" : "#ff9800");
}

function hasPrice(value: unknown) {
  return Number.isFinite(Number(value)) && Number(value) > 0;
}

const lotsFormat = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 5 });

function getPendingLines(symbol: string, orders: readonly PendingTradeOrder[], dark: boolean) {
  const lines: PendingLine[] = [];
  const baseSymbol = getBaseSymbol(symbol);
  for (const order of orders) {
    if (order.status !== "pending" || getBaseSymbol(order.symbol) !== baseSymbol || !hasPrice(order.entry_price)) continue;
    const key = "pending:" + order.id;
    const lots = lotsFormat.format(Number(order.lots));
    const label = order.type + (order.pending_type === "limit" ? " Limit" : " Stop");
    lines.push({ key, order, lots, label, price: Number(order.entry_price), color: order.type === "Buy" ? BUY_COLOR : "#f23645" });
    for (const level of protectionLevels) {
      if (!hasPrice(order[level])) continue;
      lines.push({ key: key + ":" + level, order, lots, level, label: label + " " + levelNames[level],
        price: Number(order[level]), color: levelColor(level, dark) });
    }
  }
  return lines;
}

function getTradeLines(symbol: string, positions: ReadonlyMap<string, Trade>, dark: boolean) {
  const lines: TradeLine[] = [];
  const baseSymbol = getBaseSymbol(symbol);

  for (const trade of positions.values()) {
    if (typeof trade.symbol !== "string" || getBaseSymbol(trade.symbol) !== baseSymbol) continue;

    if (hasPrice(trade.open_price)) {
      lines.push({ tradeId: trade.id, trade, price: Number(trade.open_price),
        color: trade.type === "Buy" ? BUY_COLOR : "#f23645", key: trade.id + ":entry" });
    }
    for (const level of protectionLevels) {
      if (hasPrice(trade[level])) {
        lines.push({ tradeId: trade.id, trade, price: Number(trade[level]), level,
          color: levelColor(level, dark), key: trade.id + ":" + level });
      }
    }
  }

  // Paint the newest position over older ones even after a server refresh.
  const openedAt = (line: TradeLine) => Date.parse(line.trade.open_time ?? "") || 0;
  return lines.sort((a, b) => openedAt(a) - openedAt(b));
}

export function createTradeLineLayer(
  series: ISeriesApi<"Candlestick">, chart: IChartApi, intervalSeconds: number, syncDraft: () => void, theme: Theme,
  colors: { positive: string; negative: string; text: string },
  editable = true,
) {
  const { fontFamily } = chart.options().layout;
  const dark = theme === "dark";
  const background = dark ? "#090f12" : "#ffffff";
  const compact = new Set<string>();
  let alignment: Preferences["alignment"] = "Right";
  let market = "";
  let quotes: MarketQuotes = {};
  let currency: string | undefined;
  let axes: ISeriesPrimitiveAxisView[] = [];
  let marks: { time: UTCTimestamp; buy: boolean }[] = [];
  let lines: ChartLine[] = [];
  let reserveDraft = false;
  let showHandles = false;
  let preview: DraggableLine | null = null;
  let priceFormat: Intl.NumberFormat;
  let requestUpdate: (() => void) | undefined;
  let labels: { line: ChartLine; x: number; y: number; width: number; title: string; add?: TradeProtectionLevel }[] = [];
  const labelHeight = 20;

  const displayedLine = (line: ChartLine) => preview?.key === line.key ? preview : line;
  // A new level exists only as a preview until the editor confirms it.
  function extraPreview() {
    if (!preview?.level) return null;
    const active = preview;
    if (lines.some(line => line.key === active.key)) return null;
    return lines.some(line => !line.level && ("order" in active
      ? "order" in line && line.order.id === active.order.id
      : showHandles && "trade" in line && line.tradeId === active.tradeId)) ? active : null;
  }

  function axisView(line: ChartLine): ISeriesPrimitiveAxisView {
    const coordinate = () => series.priceToCoordinate(displayedLine(line).price) ?? -1;
    return {
      coordinate,
      text: () => priceFormat.format(displayedLine(line).price),
      textColor: () => line.level && preview?.key !== line.key ? line.color : "#fff",
      backColor: () => preview?.key === line.key ? "#141414" : line.level ? background : line.color,
      visible: () => coordinate() >= 0 && coordinate() < chart.paneSize().height,
    };
  }

  function amountText(line: TradeLine) {
    const { trade, price } = line;
    if (!price || !(Number(trade.open_price) > 0)) return "—";
    const estimate = protectionEstimate({
      symbol: market, side: trade.type, volume: trade.lots, entry: Number(trade.open_price),
      price, quotes, account: { currency }, pipSize: market.endsWith("/JPY") || /^(BTC|XAU)\//.test(market) ? 0.01 : 0.0001,
    });
    return estimate.amount ?? estimate.pips;
  }

  function drawHandles(ctx: CanvasRenderingContext2D, line: ChartLine, handles: TradeProtectionLevel[], left: number, y: number) {
    for (const add of handles) {
      const text = levelNames[add];
      const name = "trade" in line ? "#" + line.trade.order_number : line.label;
      labels.push({ line, x: left, y, width: handleWidth, add, title: "Click or drag to set " + text + " · " + name });
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(left + 0.5, y - 9.5, handleWidth - 1, 19, 5);
      ctx.fillStyle = background;
      ctx.fill();
      ctx.strokeStyle = ctx.fillStyle = levelColor(add, dark);
      ctx.setLineDash([1, 2]);
      ctx.stroke();
      ctx.textAlign = "center";
      ctx.fillText(text, left + handleWidth / 2, y);
      ctx.restore();
      left += handleStep;
    }
  }

  function drawBadge(ctx: CanvasRenderingContext2D, line: TradeLine, y: number, paneWidth: number) {
    const { trade, level, color, key } = line;
    const small = compact.has(key);
    const lots = lotsFormat.format(Number(trade.lots));
    const name = level ? levelNames[level] : trade.type;
    const volume = level ? lots : (trade.type === "Buy" ? "+" : "−") + lots;
    const mark = level ? undefined : positionMark(trade, quotes, currency);
    const amount = mark ? mark.pnl + (currency && mark.pnl !== "—" ? " " + currency : "") : amountText(line);
    const title = "#" + trade.order_number + " · " + name + " · " + line.price + " · " + volume
      + " lots · " + (level || mark?.estimated ? "Estimated " : "") + amount;
    const inset = Math.min(64, Math.round(paneWidth * 0.05));
    const handles = !level && !small && showHandles
      ? protectionLevels.filter(item => !hasPrice(trade[item]) && preview?.key !== trade.id + ":" + item) : [];
    const space = handles.length * handleStep;
    const dragging = line === preview;
    const width = Math.min(paneWidth - inset - space, dragging ? 114 : small ? 44 : level ? 148 : 156);
    const x = Math.floor(alignment === "Left" ? inset : alignment === "Center"
      ? Math.max(space, (paneWidth - width) / 2) : paneWidth - width - inset);
    if (x < 0 || width <= 0) return;
    drawHandles(ctx, line, handles, alignment === "Left" ? x + width + 4 : x - space, y);
    labels.push({ line, x, y, width, title });
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x + 0.5, y - 9.5, width - 1, 19, 3);
    ctx.fillStyle = background;
    ctx.fill();
    ctx.strokeStyle = color;
    if (dragging) ctx.setLineDash([1, 2]);
    ctx.stroke();
    ctx.clip();
    ctx.textAlign = "center";
    ctx.fillStyle = color;
    if (dragging && width > 40) {
      ctx.fillText(name, x + 15, y);
      ctx.fillText(amount, x + (width + 30) / 2, y, width - 36);
      ctx.fillStyle = dark ? "#364046" : "#dce1ea";
      ctx.fillRect(x + 30, y - 6, 1, 12);
    } else if (small || dragging) {
      ctx.fillText(name, x + width / 2, y, width - 4);
    } else {
      const split = width < 110 ? Math.max(1, width - 24) : level ? 41 : 49;
      if (!level) {
        ctx.fillRect(x, y - 10, split, 20);
        ctx.fillStyle = "#fff";
      }
      if (split > 5) ctx.fillText(volume, x + split / 2, y, split - 5);
      ctx.fillStyle = !mark ? color
        : mark.pnl.startsWith("+") ? colors.positive
        : mark.pnl.startsWith("-") ? colors.negative
        : colors.text;
      if (width >= 110) ctx.fillText(amount, x + (width + split - 24) / 2, y, width - split - 30);
      ctx.fillStyle = dark ? "#364046" : "#dce1ea";
      ctx.fillRect(x + split, y - 7, 1, 14);
      ctx.fillRect(x + width - 24, y - 8, 1, 16);
      ctx.fillStyle = color;
      ctx.font = "15px " + fontFamily;
      ctx.fillText("×", x + width - 12, y);
    }
    ctx.restore();
  }

  function drawPendingBadge(ctx: CanvasRenderingContext2D, line: PendingLine, x: number, y: number, width: number) {
    const cancel = editable && !line.level && width >= 64;
    const body = cancel ? width - 24 : width;
    const split = Math.min(49, Math.round(body / 3));
    const title = line.label + " · " + line.lots + " lots · " + priceFormat.format(line.price);
    labels.push({ line, x, y, width, title: editable ? "Click or drag to modify " + title : title });
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x + 0.5, y - 9.5, width - 1, 19, 3);
    ctx.fillStyle = background;
    ctx.fill();
    ctx.strokeStyle = ctx.fillStyle = line.color;
    if (line === preview) ctx.setLineDash([1, 2]);
    ctx.stroke();
    ctx.textAlign = "center";
    ctx.fillText(line.lots, x + split / 2, y, split - 6);
    ctx.fillText(line.label, x + (body + split) / 2, y, body - split - 8);
    ctx.fillStyle = dark ? "#364046" : "#dce1ea";
    ctx.fillRect(x + split, y - 7, 1, 14);
    if (cancel) {
      ctx.fillRect(x + body, y - 8, 1, 16);
      ctx.fillStyle = line.color;
      ctx.font = "15px " + fontFamily;
      ctx.fillText("×", x + width - 12, y);
    }
    ctx.restore();
  }

  function drawPendingBadges(ctx: CanvasRenderingContext2D, visible: { line: ChartLine; y: number }[], paneWidth: number) {
    const inset = Math.min(64, Math.round(paneWidth * 0.05));
    for (const { line, y } of visible) {
      if ("trade" in line) continue;
      const handles = editable && !line.level && paneWidth >= 180
        ? protectionLevels.filter(level => !hasPrice(line.order[level]) && preview?.key !== line.key + ":" + level) : [];
      const space = handles.length * handleStep;
      const width = Math.min(editable && !line.level ? 172 : 148, paneWidth - 2 * inset - space);
      if (width < 24) continue;
      const total = width + space;
      const start = alignment === "Left" ? inset : alignment === "Center"
        ? (paneWidth - total) / 2 : paneWidth - total - inset;
      const fits = (x: number) => x >= 0 && x + total <= paneWidth && !labels.some(box =>
        Math.abs(box.y - y) < labelHeight + 2 && x < box.x + box.width + 3 && x + total + 3 > box.x);
      const gap = 172 + 2 * handleStep + 10;
      const draftSpace = reserveDraft && (start >= gap || start + total + gap <= paneWidth) ? gap : 0;
      // Shift along the price line so overlapping levels keep their true vertical coordinates.
      for (let offset = draftSpace; offset < paneWidth; offset += total + 12) {
        const x = fits(start - offset) ? start - offset : start + offset;
        if (!fits(x)) continue;
        const left = Math.round(x);
        drawHandles(ctx, line, handles, alignment === "Left" ? left + width + 4 : left, Math.round(y));
        drawPendingBadge(ctx, line, alignment === "Left" ? left : left + space, Math.round(y), width);
        break;
      }
    }
  }

  const view: IPrimitivePaneView = {
    zOrder: () => "top",
    renderer: () => ({
      draw(target) {
        target.useMediaCoordinateSpace(({ context, mediaSize }) => {
          syncDraft();
          labels = [];
          context.font = "12px " + fontFamily;
          context.textBaseline = "middle";

          for (const { time, buy } of marks) {
            const x = timeCoordinate(chart, time);
            if (x === null || x < 0 || x > mediaSize.width) continue;
            const y = mediaSize.height - 12;
            const direction = buy ? 1 : -1;
            context.fillStyle = buy ? BUY_COLOR : "#ef4848";
            context.beginPath();
            context.moveTo(x, y - direction * 5);
            context.lineTo(x - 5, y + direction * 4);
            context.lineTo(x + 5, y + direction * 4);
            context.fill();
          }

          const extra = extraPreview();
          const visible = (extra ? [...lines, extra] : lines).flatMap((line) => {
            const displayed = displayedLine(line);
            const y = series.priceToCoordinate(displayed.price);
            return y !== null && y >= 0 && y < mediaSize.height ? [{ line: displayed, y }] : [];
          });

          const active = preview && visible.find(({ line }) => line === preview);
          if (active && preview?.level) {
            const entryY = series.priceToCoordinate(Number("trade" in preview ? preview.trade.open_price : preview.order.entry_price));
            if (entryY !== null && Number.isFinite(entryY)) {
              context.save();
              context.fillStyle = active.line.color;
              context.globalAlpha = active.line.level === "take_profit" ? 0.2 : 0.3;
              context.fillRect(0, entryY, mediaSize.width, active.y - entryY);
              context.restore();
            }
          }

          for (const { line, y } of visible) {
            context.strokeStyle = line.color;
            context.lineWidth = 1;
            context.setLineDash(line === preview ? [1, 2] : "trade" in line ? [] : [5, 4]);
            context.beginPath();
            context.moveTo(0, Math.floor(y) + 0.5);
            context.lineTo(mediaSize.width, Math.floor(y) + 0.5);
            context.stroke();
          }
          context.setLineDash([]);

          // Keep one column at the actual prices. The dragged level stays on top.
          for (const { line, y } of visible) {
            if ("trade" in line && line !== preview) drawBadge(context, line, Math.round(y), mediaSize.width);
          }
          if (active && preview && "trade" in preview) drawBadge(context, preview, Math.round(active.y), mediaSize.width);
          if (visible.some(({ line }) => !("trade" in line))) drawPendingBadges(context, visible, mediaSize.width);
          // Hit-test the same stack front to back, including the × controls.
          labels.reverse();
        });
      },
    }),
  };
  const views = [view];

  function labelAt(x: number, y: number) {
    return labels.find(l => x >= l.x && x < l.x + l.width && Math.abs(y - l.y) < labelHeight / 2);
  }

  series.attachPrimitive({
    attached: (params) => { requestUpdate = params.requestUpdate; },
    detached: () => { requestUpdate = undefined; },
    paneViews: () => views,
    priceAxisViews: () => {
      const extra = extraPreview();
      return extra ? [...axes, axisView(extra)] : axes;
    },
  });

  return {
    setPositions(symbol: string, positions: ReadonlyMap<string, Trade>, pendingOrders: readonly PendingTradeOrder[], marksHidden: boolean,
      display: Pick<Preferences, "alignment" | "levels" | "positions"> & { reserveDraft: boolean }, priceOnly: boolean) {
      market = symbol;
      alignment = display.alignment;
      reserveDraft = display.reserveDraft;
      showHandles = editable && display.levels && display.positions;
      labels = [];
      lines = getTradeLines(symbol, positions, dark).filter(line => line.level ? display.levels : display.positions);
      if (display.levels) lines.push(...getPendingLines(symbol, pendingOrders, dark));
      for (const key of compact) if (!lines.some(line => line.key === key)) compact.delete(key);
      const format = series.options().priceFormat;
      const digits = symbol.startsWith("XAU/") ? 3 : format.type === "price" ? format.precision : 5;
      priceFormat = new Intl.NumberFormat("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
      axes = lines.map(axisView);
      marks = [];
      if (!marksHidden && display.positions) {
        for (const trade of positions.values()) {
          if (!trade.open_time || typeof trade.symbol !== "string" || getBaseSymbol(trade.symbol) !== getBaseSymbol(symbol)) continue;
          const opened = Date.parse(trade.open_time);
          if (!Number.isFinite(opened)) continue;
          const time = Math.floor(opened / (1000 * intervalSeconds)) * intervalSeconds as UTCTimestamp;
          marks.push({ time, buy: trade.type === "Buy" });
        }
      }
      series.applyOptions({
        autoscaleInfoProvider: (original: () => AutoscaleInfo | null) => {
          const info = original();
          if (priceOnly || !info?.priceRange || !lines.length) return info;

          const priceRange = { ...info.priceRange };
          for (const { price } of lines) {
            priceRange.minValue = Math.min(priceRange.minValue, price);
            priceRange.maxValue = Math.max(priceRange.maxValue, price);
          }
          return { ...info, priceRange };
        },
      });
      requestUpdate?.();
    },
    setPricing(next: MarketQuotes, accountCurrency: string | undefined) {
      quotes = next;
      currency = accountCurrency;
      if (lines.length) requestUpdate?.();
    },
    badgeAt(x: number, y: number) {
      const hit = labelAt(x, y);
      if (!hit) return;
      const key = hit.line.key;
      const small = compact.has(key);
      const onCross = !hit.add && !small && x >= hit.x + hit.width - 24;
      if ("order" in hit.line) {
        if (editable && onCross && !hit.line.level && hit.width >= 64) {
          return { key, tradeId: hit.line.order.id, toggle: false, action: "cancel", title: "Cancel " + hit.line.label } as const;
        }
        return { key, toggle: false, title: hit.title };
      }
      if (editable && !hit.add && !small && !hit.line.level && hit.width >= 24) {
        return {
          key, tradeId: hit.line.tradeId, toggle: false,
          action: onCross ? "close" : "edit",
          title: onCross ? "Close trade #" + hit.line.trade.order_number : "Modify position · " + hit.title,
        } as const;
      }
      const toggle = !hit.add && (small || onCross);
      const action = small ? "Expand label" : "Collapse label only";
      return { key, toggle, title: hit.title + (toggle ? " · " + action : "") };
    },
    toggleBadge(key: string) {
      if (compact.has(key)) compact.delete(key);
      else compact.add(key);
      requestUpdate?.();
    },
    setPreview(line: DraggableLine | null) {
      if (line && preview?.key === line.key && preview.price === line.price) return;
      preview = line;
      requestUpdate?.();
    },
    findDraggable(x: number, y: number): DraggableLine | null {
      if (!editable) return null;
      const label = labelAt(x, y);
      if (label?.add) {
        const { line, add } = label;
        if ("order" in line) {
          return { ...line, level: add, key: line.key + ":" + add, label: line.label + " " + levelNames[add], color: levelColor(add, dark) };
        }
        return { ...line, level: add, key: line.tradeId + ":" + add, color: levelColor(add, dark) };
      }
      if (label && "order" in label.line) return label.line;
      if (label) return label.line.level ? { ...label.line, level: label.line.level } : null;

      let nearest: DraggableLine | null = null;
      let distance = 6;
      for (const { line, y: center, add } of labels) {
        const difference = Math.abs(y - center);
        if (add || difference >= distance) continue;
        if ("order" in line) nearest = line;
        else if (line.level) nearest = { ...line, level: line.level };
        else continue;
        distance = difference;
      }
      return nearest;
    },
  };
}
