import type { AutoscaleInfo, ISeriesPrimitiveAxisView, IChartApi, UTCTimestamp, IPrimitivePaneView, ISeriesApi } from "lightweight-charts";
import type { Trade, TradeProtectionLevel } from "@/src/services/api/trade/trade.types";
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

export type TradeLineDrag = {
  line: ProtectionLine;
  pointerId: number;
  startY: number;
  offsetY: number;
  moved: boolean;
};

const BUY_COLOR = "#0789f9";
const lotsFormat = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 5 });

function getTradeLines(symbol: string, positions: ReadonlyMap<string, Trade>, dark: boolean) {
  const lines: TradeLine[] = [];
  const baseSymbol = getBaseSymbol(symbol);

  for (const trade of positions.values()) {
    if (typeof trade.symbol !== "string" || getBaseSymbol(trade.symbol) !== baseSymbol) continue;

    const levels = [
      { value: trade.open_price, color: trade.type === "Buy" ? BUY_COLOR : "#f23645" },
      { value: trade.stop_loss, color: dark ? "#ffb000" : "#996000", level: "stop_loss" },
      { value: trade.take_profit, color: dark ? "#00a88e" : "#007565", level: "take_profit" },
    ] as const;

    for (const item of levels) {
      const price = Number(item.value);
      const level = "level" in item ? item.level : undefined;
      if (Number.isFinite(price) && price > 0) {
        lines.push({ tradeId: trade.id, trade, price, color: item.color, level, key: trade.id + ":" + (level ?? "entry") });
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
  let lines: TradeLine[] = [];
  let preview: ProtectionLine | null = null;
  let requestUpdate: (() => void) | undefined;
  let labels: { line: TradeLine; x: number; y: number; width: number; title: string }[] = [];
  const labelHeight = 20;

  const displayedLine = (line: TradeLine) => preview?.key === line.key ? preview : line;
  function amountText(line: TradeLine) {
    const { trade, price } = line;
    if (!price || !(Number(trade.open_price) > 0)) return "—";
    const estimate = protectionEstimate({
      symbol: market, side: trade.type, volume: trade.lots, entry: Number(trade.open_price),
      price, quotes, account: { currency }, pipSize: market.endsWith("/JPY") || /^(BTC|XAU)\//.test(market) ? 0.01 : 0.0001,
    });
    return estimate.amount ?? estimate.pips;
  }

  function drawBadge(ctx: CanvasRenderingContext2D, line: TradeLine, y: number, paneWidth: number) {
    const { trade, level, color, key } = line;
    const small = compact.has(key);
    const lots = lotsFormat.format(Number(trade.lots));
    const name = level === "take_profit" ? "TP" : level ? "SL" : trade.type;
    const volume = level ? lots : (trade.type === "Buy" ? "+" : "−") + lots;
    const mark = level ? undefined : positionMark(trade, quotes, currency);
    const amount = mark ? mark.pnl + (currency && mark.pnl !== "—" ? " " + currency : "") : amountText(line);
    const title = "#" + trade.order_number + " · " + name + " · " + line.price + " · " + volume
      + " lots · " + (level || mark?.estimated ? "Estimated " : "") + amount;
    const inset = Math.min(64, Math.round(paneWidth * 0.05));
    const width = Math.min(paneWidth - inset, small ? 44 : 156);
    const x = Math.floor(alignment === "Left" ? inset : alignment === "Center"
      ? (paneWidth - width) / 2 : paneWidth - width - inset);
    if (x < 0 || width <= 0) return;
    labels.push({ line, x, y, width, title });
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x + 0.5, y - 9.5, width - 1, 19, 3);
    ctx.fillStyle = background;
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.stroke();
    ctx.clip();
    ctx.textAlign = "center";
    ctx.fillStyle = color;
    if (small) {
      ctx.fillText(name, x + width / 2, y, width - 4);
    } else {
      const split = level ? 41 : 49;
      if (!level) {
        ctx.fillRect(x, y - 10, split, 20);
        ctx.fillStyle = "#fff";
      }
      ctx.fillText(volume, x + split / 2, y, split - 5);
      ctx.fillStyle = !mark ? color
        : mark.pnl.startsWith("+") ? colors.positive
        : mark.pnl.startsWith("-") ? colors.negative
        : colors.text;
      ctx.fillText(amount, x + (width + split - 24) / 2, y, Math.max(1, width - split - 30));
      ctx.fillStyle = dark ? "#364046" : "#dce1ea";
      ctx.fillRect(x + split, y - 7, 1, 14);
      ctx.fillRect(x + width - 24, y - 8, 1, 16);
      ctx.fillStyle = color;
      ctx.font = "15px " + fontFamily;
      ctx.fillText("×", x + width - 12, y);
    }
    ctx.restore();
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

          const visible = lines.flatMap((line) => {
            const displayed = displayedLine(line);
            const y = series.priceToCoordinate(displayed.price);
            return y !== null && y >= 0 && y < mediaSize.height ? [{ line: displayed, y }] : [];
          });

          for (const { line, y } of visible) {
            context.strokeStyle = line.color;
            context.lineWidth = 1;
            context.setLineDash([]);
            context.beginPath();
            context.moveTo(0, Math.floor(y) + 0.5);
            context.lineTo(mediaSize.width, Math.floor(y) + 0.5);
            context.stroke();
          }

          // Keep one column at the actual prices. The dragged level stays on top.
          for (const { line, y } of visible) {
            if (line !== preview) drawBadge(context, line, Math.round(y), mediaSize.width);
          }
          const active = preview && visible.find(({ line }) => line === preview);
          if (active) drawBadge(context, active.line, Math.round(active.y), mediaSize.width);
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
    priceAxisViews: () => axes,
  });

  return {
    setPositions(symbol: string, positions: ReadonlyMap<string, Trade>, marksHidden: boolean,
      display: Pick<Preferences, "alignment" | "levels" | "positions">, priceOnly: boolean) {
      market = symbol;
      alignment = display.alignment;
      labels = [];
      lines = getTradeLines(symbol, positions, dark).filter(line => line.level ? display.levels : display.positions);
      for (const key of compact) if (!lines.some(line => line.key === key)) compact.delete(key);
      const format = series.options().priceFormat;
      const digits = symbol.startsWith("XAU/") ? 3 : format.type === "price" ? format.precision : 5;
      const priceFormat = new Intl.NumberFormat("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
      axes = lines.map(line => {
        const coordinate = () => series.priceToCoordinate(displayedLine(line).price) ?? -1;
        return {
          coordinate,
          text: () => priceFormat.format(displayedLine(line).price),
          textColor: () => line.level ? line.color : "#fff",
          backColor: () => line.level ? background : line.color,
          visible: () => coordinate() >= 0 && coordinate() < chart.paneSize().height,
        };
      });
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
      if (small) return { key, action: "toggle", title: hit.title + " · Expand label" } as const;
      if (x < hit.x + hit.width - 24) return { key, title: hit.title };
      return hit.line.level
        ? { key, action: "toggle", title: hit.title + " · Collapse label only" } as const
        : { key, action: "close", tradeId: hit.line.tradeId, title: hit.title + " · Close position" } as const;
    },
    toggleBadge(key: string) {
      if (compact.has(key)) compact.delete(key);
      else compact.add(key);
      requestUpdate?.();
    },
    setPreview(line: ProtectionLine | null) {
      preview = line;
      requestUpdate?.();
    },
    findProtection(x: number, y: number) {
      const label = labelAt(x, y);
      if (label) return label.line.level ? { ...label.line, level: label.line.level } : null;

      let nearest: ProtectionLine | null = null;
      let distance = 6;
      for (const { line, y: center } of labels) {
        const difference = Math.abs(y - center);
        if (line.level && difference < distance) {
          nearest = { ...line, level: line.level };
          distance = difference;
        }
      }
      return nearest;
    },
  };
}
