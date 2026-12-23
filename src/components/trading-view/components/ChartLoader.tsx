import "./ChartLoader.css";

// Decorative candles only. The loading state never displays simulated prices.
const candles = [
  [35, 97, 13], [51, 88, 20], [67, 96, 18], [83, 83, 26], [99, 61, 23],
  [115, 65, 12], [131, 81, 22], [147, 68, 14], [163, 51, 23], [179, 57, 18],
  [341, 92, 17], [357, 79, 26], [373, 65, 12], [389, 73, 18], [405, 56, 24],
  [421, 40, 14], [437, 50, 17], [453, 65, 21], [469, 56, 16], [485, 46, 13],
];
const trace = "M0 117 25 111 50 119 76 103 93 106 115 87 133 103 151 97 175 78 205 87 260 80 315 91 340 114 361 103 375 87 393 96 415 73 431 79 449 66 470 81 494 65 520 59";

export default function ChartLoader({ symbol, message }: { symbol?: string; message: string }) {
  return (
    <div className="chart-loader" role="status" aria-atomic="true">
      <div className="chart-loader-art" aria-hidden="true">
        <svg className="chart-loader-market" viewBox="0 0 520 160" fill="currentColor">
          {candles.map(([x, y, height], index) => (
            <g key={x} transform={`translate(${x} ${y})`}>
              <g className="chart-loader-candle" style={{ animationDelay: `${index * 0.12 - 2.4}s` }}>
                <path d={`M0 ${-height / 2 - 6} v${height + 12}`} stroke="currentColor" strokeWidth="1.5" />
                <rect x="-4" y={-height / 2} width="8" height={height} rx="1.5" />
              </g>
            </g>
          ))}
          <g fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round">
            <path d={trace} opacity=".35" />
            <path className="chart-loader-trace" d={trace} pathLength="100" strokeDasharray="19 81" />
          </g>
        </svg>
        <div className="chart-loader-mark">
          <svg viewBox="0 0 112 112" fill="none">
            <circle cx="56" cy="56" r="52" stroke="currentColor" opacity=".22" />
            <g className="chart-loader-orbit">
              <circle cx="56" cy="56" r="52" stroke="currentColor" strokeWidth="2.5"
                strokeDasharray="74 253" strokeLinecap="round" transform="rotate(-82 56 56)" />
              <circle cx="108" cy="56" r="4" fill="currentColor" />
            </g>
          </svg>
        </div>
      </div>
      {symbol && <span className="woxb-panel-title">{symbol}</span>}
      <span className="chart-loader-message">{message}</span>
    </div>
  );
}
