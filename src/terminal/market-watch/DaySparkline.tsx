import type { DayPreview } from "./quotePreview";

export function DaySparkline({ preview, latest }: { preview: DayPreview; latest: number }) {
  const { open, closes } = preview;
  const points = [open, ...closes, latest];
  const low = Math.min(...points);
  const range = Math.max(...points) - low;
  const y = (price: number) => range ? 17 - (price - low) / range * 14 : 10;
  const path = points.map((price, i) => `${i * 48 / (points.length - 1)},${y(price)}`).join(" ");
  return (
    <svg width="48" height="20" viewBox="0 0 48 20" aria-hidden>
      <path d={`M0 ${y(open)}h48`} stroke="currentColor" strokeDasharray="1 2" opacity=".6" />
      <polygon points={`0,20 ${path} 48,20`} fill="currentColor" opacity=".14" />
      <polyline points={path} fill="none" stroke="currentColor" strokeWidth=".9" />
    </svg>
  );
}
