"use server";

import "server-only";
import { cookies } from "next/headers";
import { readTraderAccount } from "@/src/terminal/topbar/utils/accountDetails";
import ENDPOINTS from "./core/endpoints";
import { getInitialData, serverGet } from "./core/server";
import type { ChartSettingsRecord } from "./chart-settings/chart-settings.types";
import type { AppliedIndicatorsRecord } from "./indicators/indicators.types";
import type { ChartDrawingsRecord } from "./drawings/drawings.types";

async function matchesAccount(accountId: string, symbolId: string) {
  const store = await cookies();
  return !store.has("view_token") && !!accountId && !!symbolId &&
    readTraderAccount(store.get("trader_account")?.value)?.id === accountId;
}

export async function getInitialChartSettings(accountId: string, symbolId: string) {
  if (!await matchesAccount(accountId, symbolId)) return;
  const result = await serverGet<ChartSettingsRecord>(ENDPOINTS.WEB_TRADER.CHART_SETTINGS(accountId, symbolId));
  if (result.status === "error" && result.statusCode === 404 && result.message === "Chart settings not found.") {
    return null;
  }
  return result.status === "ready" ? result.data.data : undefined;
}

export async function getInitialAppliedIndicators(accountId: string, symbolId: string) {
  if (!await matchesAccount(accountId, symbolId)) return;
  const data = await getInitialData<AppliedIndicatorsRecord>(ENDPOINTS.WEB_TRADER.INDICATORS(accountId, symbolId));
  return Array.isArray(data?.indicators) ? data : undefined;
}

export async function getInitialDrawings(accountId: string, symbolId: string, timeframe: string) {
  if (!await matchesAccount(accountId, symbolId) || !timeframe) return;
  const data = await getInitialData<ChartDrawingsRecord>(ENDPOINTS.WEB_TRADER.DRAWINGS(accountId, symbolId, timeframe));
  return Array.isArray(data?.drawings) ? data : undefined;
}
