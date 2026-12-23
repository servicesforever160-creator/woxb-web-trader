import type { Trade } from "@/src/services/api/trade/trade.types";

export function downloadTradingLog(
  open: ReadonlyMap<string, Trade>,
  closed: ReadonlyMap<string, Trade>,
) {
  const timestamp = new Date().toISOString();
  const lines = [
    "WOXB Web Trader | " + timestamp,
    "Open positions and trades closed during this session",
    "",
  ];

  for (const [section, trades] of [
    ["Open positions", open],
    ["Closed this session", closed],
  ] as const) {
    lines.push(section + " (" + trades.size + ")");
    for (const trade of trades.values()) {
      lines.push(
        [
          "#" + trade.order_number,
          trade.symbol,
          trade.type,
          trade.lots + " lots",
          "Opened " + (trade.open_time ?? "—") + " at " + trade.open_price,
          trade.close_time
            ? "Closed " + trade.close_time + " at " + trade.close_price
            : "Current price " + (trade.current_price ?? "—"),
          "SL " + (trade.stop_loss ?? "—"),
          "TP " + (trade.take_profit ?? "—"),
          "P/L " + trade.pnl,
        ].join(" | "),
      );
    }
    lines.push("");
  }

  const url = URL.createObjectURL(new Blob([lines.join("\r\n")], { type: "text/plain;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "WOXB-session-" + timestamp.replaceAll(":", "-") + ".txt";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
