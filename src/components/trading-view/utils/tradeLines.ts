import type { AutoscaleInfo, IPrimitivePaneView, ISeriesApi } from "lightweight-charts";
import type { Trade, TradeProtectionLevel } from "@/src/services/api/trade/trade.types";
import { getBaseSymbol } from "@/src/terminal/market-watch/symbols.data";
import { CANDLE_COLORS } from "../constants/chart";

type TradeLine = {
  tradeId: string;
  price: number;
  label: string;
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

function getTradeLines(symbol: string, positions: ReadonlyMap<string, Trade>) {
  const lines: TradeLine[] = [];
  const baseSymbol = getBaseSymbol(symbol);

  for (const trade of positions.values()) {
    if (typeof trade.symbol !== "string" || getBaseSymbol(trade.symbol) !== baseSymbol) continue;

    const order = `#${trade.order_number}`;
    const levels = [
      { value: trade.open_price, label: order, color: "#2962ff" },
      { value: trade.stop_loss, label: `SL ${order}`, color: CANDLE_COLORS.downColor, level: "stop_loss" },
      { value: trade.take_profit, label: `TP ${order}`, color: CANDLE_COLORS.upColor, level: "take_profit" },
    ] as const;

    for (const { value, ...style } of levels) {
      const price = Number(value);
      if (Number.isFinite(price) && price > 0) lines.push({ tradeId: trade.id, price, ...style });
    }
  }

  return lines;
}

export function createTradeLineLayer(series: ISeriesApi<"Candlestick">) {
  let lines: TradeLine[] = [];
  let preview: ProtectionLine | null = null;
  let requestUpdate: (() => void) | undefined;
  let labels: { line: TradeLine; x: number; y: number; width: number }[] = [];
  const labelHeight = 18;

  const view: IPrimitivePaneView = {
    zOrder: () => "top",
    renderer: () => ({
      draw(target) {
        target.useMediaCoordinateSpace(({ context, mediaSize }) => {
          labels = [];
          context.font = "12px sans-serif";
          context.textBaseline = "middle";

          const visible = lines.flatMap((line) => {
            const displayed = preview?.tradeId === line.tradeId && preview.level === line.level ? preview : line;
            const y = series.priceToCoordinate(displayed.price);
            return y !== null && y >= 0 && y < mediaSize.height ? [{ line: displayed, y }] : [];
          });

          for (const { line, y } of visible) {
            context.strokeStyle = line.color;
            context.lineWidth = 1;
            context.setLineDash(line.level ? [5, 4] : []);
            context.beginPath();
            context.moveTo(0, y);
            context.lineTo(mediaSize.width, y);
            context.stroke();
          }

          for (const { line, y } of visible) {
            const width = Math.ceil(context.measureText(line.label).width) + 12;
            let x = mediaSize.width - width - 8;
            for (const label of labels) {
              if (Math.abs(label.y - y) < labelHeight && x < label.x + label.width && x + width > label.x) {
                x = label.x - width - 4;
              }
            }

            labels.push({ line, x, y, width });
            context.fillStyle = line.color;
            context.fillRect(x, y - labelHeight / 2, width, labelHeight);
            context.fillStyle = "#fff";
            context.fillText(line.label, x + 6, y);
          }
        });
      },
    }),
  };
  const views = [view];

  series.attachPrimitive({
    attached: (params) => { requestUpdate = params.requestUpdate; },
    detached: () => { requestUpdate = undefined; },
    paneViews: () => views,
  });

  return {
    setPositions(symbol: string, positions: ReadonlyMap<string, Trade>) {
      lines = getTradeLines(symbol, positions);
      series.applyOptions({
        autoscaleInfoProvider: (original: () => AutoscaleInfo | null) => {
          const info = original();
          if (!info?.priceRange || !lines.length) return info;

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
    setPreview(line: ProtectionLine | null) {
      preview = line;
      requestUpdate?.();
    },
    findProtection(x: number, y: number) {
      const label = labels.find(({ x: left, y: center, width }) =>
        x >= left && x <= left + width && Math.abs(y - center) <= labelHeight / 2,
      );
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
