import type { Theme } from "@/src/terminal/hooks/useTheme";
import type { Timeframe } from "../types/chart";
import { TIMEFRAMES } from "../constants/chart";

export type TradingViewChartProps = { symbol: string; interval: Timeframe; theme: Theme };

export function tradingViewChart({ symbol, interval, theme }: TradingViewChartProps) {
  // Pass only a public instrument and chart preferences. Never include broker suffixes or session URLs.
  const ticker = symbol.split(".")[0].replaceAll("/", "").toUpperCase();
  const valid = /^[A-Z0-9_-]{1,24}$/.test(ticker);
  const market = !valid ? "" : /^(XAU|XAG|EUR|GBP|AUD|NZD|CAD|CHF|USD|JPY)(USD|EUR|GBP|AUD|NZD|CAD|CHF|JPY)$/.test(ticker)
    ? "OANDA:" + ticker : /^(BTC|ETH)USD$/.test(ticker) ? "COINBASE:" + ticker : ticker;
  const minutes = String(TIMEFRAMES[interval].seconds / 60);
  const url = new URL("https://www.tradingview.com/chart/");
  if (market) url.searchParams.set("symbol", market);
  url.searchParams.set("interval", minutes);
  const config = {
    autosize: true, symbol: market, interval: minutes, timezone: "Etc/UTC",
    theme: theme === "dark" ? "dark" : "light", style: "1", locale: "en",
    allow_symbol_change: true, hide_top_toolbar: false, hide_side_toolbar: false,
    withdateranges: true, calendar: false,
  };
  // Load the Advanced Chart iframe on TradingView's own origin, isolated from the terminal.
  const widget = "https://www.tradingview-widget.com/embed-widget/advanced-chart/?locale=en#" +
    encodeURIComponent(JSON.stringify(config));
  return { market, widget, href: url.href };
}
