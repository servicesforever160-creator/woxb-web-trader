import type { Candle } from "@/src/types/market";

export default function ChartHeader({ symbol, timeframe, candle, signal, ask }: {
  signal?: "up" | "down" | "waiting";
  ask?: number | null;
  symbol: string;
  timeframe: string;
  candle?: Pick<Candle, "open" | "high" | "low" | "close">;
}) {
  const change = candle ? candle.close - candle.open : 0;
  const format = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 8 });
  return (
    <div className="chart-ohlc" data-negative={change < 0}>
      <span>{symbol} · {timeframe}</span>
      {signal && <span aria-label="Latest bid movement" style={{ color: signal === "waiting" ? undefined
        : signal === "up" ? "var(--terminal-positive)" : "var(--terminal-negative)" }}>
        {signal === "up" ? "↑" : signal === "down" ? "↓" : "—"}
      </span>}
      {ask !== undefined && <span style={{ color: "var(--terminal-buy)" }}>Ask {ask === null ? "—" : format(ask)}</span>}
      {candle && <>
        <span>O <b>{format(candle.open)}</b></span>
        <span>H <b>{format(candle.high)}</b></span>
        <span>L <b>{format(candle.low)}</b></span>
        <span>C <b>{format(candle.close)}</b></span>
        {candle.open !== 0 && <b>{change > 0 && "+"}{format(change)} ({(change / candle.open * 100).toFixed(2)}%)</b>}
      </>}
    </div>
  );
}
