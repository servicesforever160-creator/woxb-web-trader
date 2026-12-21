export function candleCountdown(startMs: number, intervalSeconds: number, nowMs: number) {
  const remaining = Math.ceil((startMs + intervalSeconds * 1000 - nowMs) / 1000);
  // Never start a new interval until a candle for it has actually arrived.
  if (!Number.isFinite(remaining) || remaining <= 0 || nowMs < startMs) return null;
  const minutes = String(Math.floor(remaining / 60)).padStart(2, "0");
  return minutes + ":" + String(remaining % 60).padStart(2, "0");
}
