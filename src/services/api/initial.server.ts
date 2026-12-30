import "server-only";

import { getQuoteSymbol, resolveActiveSymbol, toMarketSymbols } from "@/src/terminal/market-watch/symbols.data";
import { DEFAULT_TOPBAR_SYMBOLS } from "@/src/terminal/topbar/constants/instruments.data";
import { TIMEFRAMES } from "@/src/components/trading-view/constants/chart";
import type { Candle } from "@/src/types/market";
import { getInitialChartSettings } from "./chart.server";
import ENDPOINTS from "./core/endpoints";
import { getInitialData } from "./core/server";
import type { GetMyAccountsResponse } from "./account/get-my-accounts.api";
import type { MarketSymbols } from "./market/get-market-symbols.api";
import type { WebTraderSettings } from "./settings/settings.types";
import type { ChartTemplate } from "./templates/templates.types";
import type { CustomIndicator } from "./custom-indicators/custom-indicator.types";
import type { PriceAlert } from "./price-alerts/price-alerts.types";
import type { PendingTradeOrder, TradePage } from "./trade/trade.types";
import type { FavoriteDrawingToolsRecord } from "./drawings/drawings.types";

async function initialChart(accountId: string, selected: string, market?: MarketSymbols, shortcuts?: string[]) {
  if (!market || !Array.isArray(shortcuts) || !Object.values(market).every(entries =>
    Array.isArray(entries) && entries.every(entry => typeof entry?.symbol === "string")
  )) return;

  const symbols = toMarketSymbols(market);
  const available = new Set(symbols.map(item => item.symbol));
  const added = shortcuts.filter(item => typeof item === "string").map(getQuoteSymbol).filter(item => available.has(item));
  const symbol = resolveActiveSymbol(added, selected);
  const symbolId = symbols.find(item => item.symbol === symbol)?.symbolId;
  if (!symbolId) return;

  const settings = await getInitialChartSettings(accountId, symbolId);
  if (settings === null) return { accountId, symbolId, settings, history: undefined };
  if (!settings || !Object.hasOwn(TIMEFRAMES, settings.interval)) return;
  const history = await getInitialData<Candle[]>(ENDPOINTS.TRADING_CENTER.HISTORY, {
    symbol: symbol.replaceAll("/", ""), interval: settings.interval, outputSize: 200,
  });
  return { accountId, symbolId, settings, history: Array.isArray(history) ? history : undefined };
}

export async function getInitialTerminalData(accountId: string, selected = DEFAULT_TOPBAR_SYMBOLS[0]) {
  const { SYMBOLS, WEB_TRADER, TRADE } = ENDPOINTS;
  const marketRequest = getInitialData<MarketSymbols>(SYMBOLS.MARKETS);
  const shortcutsRequest = getInitialData<string[]>(SYMBOLS.SHORTCUTS);
  const chartRequest = Promise.all([marketRequest, shortcutsRequest])
    .then(([market, shortcuts]) => initialChart(accountId, selected, market, shortcuts));
  const [market, favorites, shortcuts, settings, templates, indicators, alerts, positions, pending, tools, accounts, chart] =
    await Promise.all([
      marketRequest,
      getInitialData<string[]>(SYMBOLS.FAVORITES),
      shortcutsRequest,
      getInitialData<WebTraderSettings>(WEB_TRADER.SETTINGS),
      getInitialData<ChartTemplate[]>(WEB_TRADER.TEMPLATES),
      getInitialData<CustomIndicator[]>(WEB_TRADER.CUSTOM_INDICATORS),
      getInitialData<PriceAlert[]>(WEB_TRADER.PRICE_ALERTS),
      getInitialData<TradePage>(TRADE.OPEN_MY_ACCOUNT, { page: 1, limit: 10 }),
      getInitialData<PendingTradeOrder[]>(TRADE.PENDING),
      getInitialData<FavoriteDrawingToolsRecord>(WEB_TRADER.FAVORITE_DRAWING_TOOLS),
      getInitialData<GetMyAccountsResponse>(WEB_TRADER.MY_ACCOUNTS),
      chartRequest,
    ]);

  return {
    chart,
    market: market && Object.values(market).every(Array.isArray) ? market : undefined,
    favorites: Array.isArray(favorites) ? favorites : undefined,
    shortcuts: Array.isArray(shortcuts) ? shortcuts : undefined,
    settings: Array.isArray(settings?.settings?.savedLayouts) ? settings : undefined,
    templates: Array.isArray(templates) ? templates : undefined,
    indicators: Array.isArray(indicators) ? indicators : undefined,
    alerts: Array.isArray(alerts) ? alerts : undefined,
    positions: Array.isArray(positions?.data) && positions.pagination ? positions : undefined,
    pending: Array.isArray(pending) ? pending : undefined,
    tools: Array.isArray(tools?.favorite_drawing_tools) ? tools : undefined,
    accounts: Array.isArray(accounts?.accounts) ? accounts : undefined,
  };
}

export type InitialTerminalData = Awaited<ReturnType<typeof getInitialTerminalData>>;
