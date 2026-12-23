export default function ChartLoader({ symbol, message }: { symbol?: string; message: string }) {
  return (
    <div className="chart-loader" role="status" aria-atomic="true">
      <svg aria-hidden="true" viewBox="0 0 76 48" fill="currentColor">
        <g><path d="M8 20v23" /><rect x="4" y="25" width="8" height="13" rx="1.5" /></g>
        <g><path d="M23 8v28" /><rect x="19" y="14" width="8" height="17" rx="1.5" /></g>
        <g><path d="M38 15v30" /><rect x="34" y="21" width="8" height="17" rx="1.5" /></g>
        <g><path d="M53 4v32" /><rect x="49" y="10" width="8" height="20" rx="1.5" /></g>
        <g><path d="M68 2v20" /><rect x="64" y="6" width="8" height="12" rx="1.5" /></g>
      </svg>
      {symbol && <span className="woxb-panel-title">{symbol}</span>}
      <span>{message}</span>
    </div>
  );
}
